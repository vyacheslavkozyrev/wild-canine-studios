import { createHmac, randomBytes } from "node:crypto";
import {
  GALLERY_ATTEMPT_WINDOW_MINUTES,
  GALLERY_MAX_WRONG_ATTEMPTS,
  decideAttempt,
  type AttemptDecision,
} from "@wcs/core";

/** Entries kept per counter table; the oldest is dropped beyond this (F-18 AC-024). */
export const GALLERY_GUARD_MAX_ENTRIES = 10_000;

/**
 * Counts wrong passwords per link and per client address (F-18 D7). The caller checks first,
 * compares the password only when allowed, then records a wrong try or clears the link.
 * `address` is the trusted forwarding address; when it is missing only the link limit applies.
 */
export interface GalleryAttemptGuard {
  /** May a password be compared now? The same answer for an unknown and a known token. */
  check(token: string, address: string | undefined): AttemptDecision;
  /** Records a wrong password against the link and the address. */
  recordWrong(token: string, address: string | undefined): void;
  /** Wrong tries still allowed on the link in the window (0 when it is locked). */
  triesLeft(token: string): number;
  /** A correct password clears the count of that link. */
  clearLink(token: string): void;
}

export function createGalleryAttemptGuard(
  now: () => Date,
  maxEntries: number = GALLERY_GUARD_MAX_ENTRIES,
): GalleryAttemptGuard {
  const key = randomBytes(32);
  const links = new Map<string, Date[]>();
  const addresses = new Map<string, Date[]>();

  // Ids are keyed hashes, so neither the token nor the address is stored or recoverable.
  const id = (kind: string, value: string): string =>
    createHmac("sha256", key)
      .update(kind)
      .update("\0")
      .update(value)
      .digest("hex");

  function remember(
    table: Map<string, Date[]>,
    entry: string,
    time: Date,
  ): void {
    const times = table.get(entry) ?? [];
    times.push(time);
    // Only the newest tries decide the lock, so one entry never grows past the limit.
    if (times.length > GALLERY_MAX_WRONG_ATTEMPTS)
      times.splice(0, times.length - GALLERY_MAX_WRONG_ATTEMPTS);
    table.delete(entry);
    table.set(entry, times);
    while (table.size > maxEntries) {
      const oldest = table.keys().next();
      if (oldest.done) break;
      table.delete(oldest.value);
    }
  }

  function decide(table: Map<string, Date[]>, entry: string): AttemptDecision {
    return decideAttempt(table.get(entry) ?? [], now());
  }

  return {
    check(token, address) {
      const link = decide(links, id("link", token));
      if (!link.allowed || address === undefined) return link;
      return decide(addresses, id("address", address));
    },
    recordWrong(token, address) {
      const time = now();
      remember(links, id("link", token), time);
      if (address !== undefined)
        remember(addresses, id("address", address), time);
    },
    triesLeft(token) {
      const start = now().getTime() - GALLERY_ATTEMPT_WINDOW_MINUTES * 60_000;
      const used = (links.get(id("link", token)) ?? []).filter(
        (time) => time.getTime() > start,
      ).length;
      return Math.max(0, GALLERY_MAX_WRONG_ATTEMPTS - used);
    },
    clearLink(token) {
      links.delete(id("link", token));
    },
  };
}
