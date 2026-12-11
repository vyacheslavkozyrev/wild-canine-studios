import { err, ok, type FieldPath, type Result } from "./result.js";

/** A whole, non-negative number of cents that integer arithmetic keeps exact. */
export function isWholeCents(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

/** A whole percent from 0 to 100. */
export function isWholePercent(value: unknown): value is number {
  return (
    Number.isInteger(value) &&
    (value as number) >= 0 &&
    (value as number) <= 100
  );
}

/**
 * `percent` % of `cents`, rounded half up to the whole cent
 * (1995 at 10 % → 200; 1994 at 10 % → 199).
 */
export function percentOfCents(
  cents: number,
  percent: number,
  path: { readonly cents?: FieldPath; readonly percent?: FieldPath } = {},
): Result<number> {
  if (!isWholeCents(cents)) return err("invalid_amount", path.cents);
  if (!isWholePercent(percent)) return err("invalid_percent", path.percent);
  const product = cents * percent;
  if (!Number.isSafeInteger(product)) return err("invalid_amount", path.cents);
  // Integer remainder keeps the rounding exact for every safe product.
  const remainder = product % 100;
  return ok((product - remainder) / 100 + (remainder >= 50 ? 1 : 0));
}
