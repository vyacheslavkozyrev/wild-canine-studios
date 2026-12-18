import type { Instant } from "./entities.js";

// Spam rules of the review form (F-22 D7). Pure: the caller passes the time.

/** Least time between opening the form and sending it, in seconds. */
export const REVIEW_MIN_FORM_SECONDS = 5;

/** Submits allowed per link, and per client address, in the window. */
export const REVIEW_MAX_SUBMITS = 5;

export const REVIEW_SUBMIT_WINDOW_MINUTES = 15;

const WINDOW_MS = REVIEW_SUBMIT_WINDOW_MINUTES * 60_000;

/**
 * True when the form was sent sooner than the minimum time after it was opened, or the opening
 * time is in the future (an altered timestamp).
 */
export function isFormTooFast(openedAt: Instant, now: Instant): boolean {
  const elapsed = now.getTime() - openedAt.getTime();
  return elapsed < REVIEW_MIN_FORM_SECONDS * 1000;
}

/** A filled honeypot field marks a bot; blanks and whitespace do not. */
export function isHoneypotFilled(value: string | null | undefined): boolean {
  return (value ?? "").trim().length > 0;
}

export type SubmitDecision =
  | { readonly allowed: true }
  | { readonly allowed: false; readonly retryAfterSeconds: number };

/**
 * Given the times of the earlier submits of one link or one address, may another be taken now?
 * Submits older than the window do not count; at the limit the lock lasts until the oldest
 * counted submit leaves the window.
 */
export function decideSubmitAttempt(
  submitTimes: readonly Instant[],
  now: Instant,
): SubmitDecision {
  const start = now.getTime() - WINDOW_MS;
  const recent = submitTimes
    .map((time) => time.getTime())
    .filter((time) => time > start && time <= now.getTime())
    .sort((a, b) => a - b);
  if (recent.length < REVIEW_MAX_SUBMITS) return { allowed: true };
  const oldest = recent[recent.length - REVIEW_MAX_SUBMITS] ?? 0;
  const left = oldest + WINDOW_MS - now.getTime();
  return { allowed: false, retryAfterSeconds: Math.ceil(left / 1000) };
}
