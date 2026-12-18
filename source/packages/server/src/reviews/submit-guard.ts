import { createHmac, randomBytes } from "node:crypto";
import {
  REVIEW_MAX_SUBMITS,
  decideSubmitAttempt,
  isFormTooFast,
  type SubmitDecision,
} from "@wcs/core";
import { readFormOpened } from "./form-stamp.js";

/** Entries kept per counter table; the oldest is dropped beyond this (F-22 AC-018). */
export const REVIEW_GUARD_MAX_ENTRIES = 10_000;

/**
 * Counts review submits per link and per client address (F-22 D7, the pattern of F-18). The
 * caller checks first, then records the attempt whatever its result. `address` is the trusted
 * forwarding address; when it is missing only the link limit applies. In memory only.
 */
export interface ReviewSubmitGuard {
  /** May a submit be taken now? The same answer for an unknown and a known token. */
  check(token: string, address: string | undefined): SubmitDecision;
  /** Records a submit against the link and the address. */
  record(token: string, address: string | undefined): void;
}

export function createReviewSubmitGuard(
  now: () => Date,
  maxEntries: number = REVIEW_GUARD_MAX_ENTRIES,
): ReviewSubmitGuard {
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
    // Only the newest submits decide the lock, so one entry never grows past the limit.
    if (times.length > REVIEW_MAX_SUBMITS)
      times.splice(0, times.length - REVIEW_MAX_SUBMITS);
    table.delete(entry);
    table.set(entry, times);
    while (table.size > maxEntries) {
      const oldest = table.keys().next();
      if (oldest.done) break;
      table.delete(oldest.value);
    }
  }

  function decide(table: Map<string, Date[]>, entry: string): SubmitDecision {
    return decideSubmitAttempt(table.get(entry) ?? [], now());
  }

  return {
    check(token, address) {
      const link = decide(links, id("link", token));
      if (!link.allowed || address === undefined) return link;
      return decide(addresses, id("address", address));
    },
    record(token, address) {
      const time = now();
      remember(links, id("link", token), time);
      if (address !== undefined)
        remember(addresses, id("address", address), time);
    },
  };
}

export type FormTiming = "ok" | "too_fast" | "invalid";

/**
 * Checks the signed form-open timestamp: `invalid` when it is missing, malformed or forged,
 * `too_fast` when the form was sent sooner than the minimum time, else `ok` (F-22 AC-017).
 */
export function checkFormTiming(
  stamp: string | undefined,
  secret: string,
  now: Date,
): FormTiming {
  if (stamp === undefined) return "invalid";
  const openedAt = readFormOpened(stamp, secret);
  if (openedAt === undefined) return "invalid";
  return isFormTooFast(openedAt, now) ? "too_fast" : "ok";
}
