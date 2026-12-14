import type { Instant } from "./entities.js";

/** Wrong passwords allowed in the window (F-18 D7). */
export const GALLERY_MAX_WRONG_ATTEMPTS = 5;

export const GALLERY_ATTEMPT_WINDOW_MINUTES = 15;

const WINDOW_MS = GALLERY_ATTEMPT_WINDOW_MINUTES * 60_000;

export type AttemptDecision =
  | { readonly allowed: true }
  | { readonly allowed: false; readonly retryAfterSeconds: number };

/**
 * Given the times of the wrong tries, may another try be compared now? Tries older than the
 * window do not count; at the limit the lock lasts until the oldest counted try leaves the window.
 */
export function decideAttempt(
  attemptTimes: readonly Instant[],
  now: Instant,
): AttemptDecision {
  const start = now.getTime() - WINDOW_MS;
  const recent = attemptTimes
    .map((time) => time.getTime())
    .filter((time) => time > start && time <= now.getTime())
    .sort((a, b) => a - b);
  if (recent.length < GALLERY_MAX_WRONG_ATTEMPTS) return { allowed: true };
  const oldest = recent[recent.length - GALLERY_MAX_WRONG_ATTEMPTS] ?? 0;
  const left = oldest + WINDOW_MS - now.getTime();
  return { allowed: false, retryAfterSeconds: Math.ceil(left / 1000) };
}
