import { isWholeCents } from "@wcs/core";

const THOUSANDS = /\B(?=(\d{3})+(?!\d))/g;

/**
 * Shows an amount of cents in US dollars, the same in both languages (F-06
 * AC-012): whole dollars without cents (`$100`), other amounts with two
 * decimals (`$12.50`). It only places the decimal point in the digits the
 * reader returned; it never computes a price.
 */
export function formatUsd(cents: number): string {
  if (!isWholeCents(cents)) {
    throw new Error(
      `formatUsd: ${String(cents)} is not a whole number of cents`,
    );
  }
  const digits = String(cents).padStart(3, "0");
  const dollars = digits.slice(0, -2).replace(THOUSANDS, ",");
  const rest = digits.slice(-2);
  return rest === "00" ? `$${dollars}` : `$${dollars}.${rest}`;
}
