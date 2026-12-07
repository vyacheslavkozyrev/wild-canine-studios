import { isWholeCents } from "@wcs/core";

const THOUSANDS = /\B(?=(\d{3})+(?!\d))/g;

/** The dollars (with thousands commas) and the two cent digits of `cents`.
 * It only places the decimal point in the digits; it never computes a price. */
function dollarsAndCents(cents: number, caller: string): [string, string] {
  if (!isWholeCents(cents)) {
    throw new Error(
      `${caller}: ${String(cents)} is not a whole number of cents`,
    );
  }
  const digits = String(cents).padStart(3, "0");
  return [digits.slice(0, -2).replace(THOUSANDS, ","), digits.slice(-2)];
}

/**
 * Shows an amount of cents in US dollars, the same in both languages (F-06
 * AC-012): whole dollars without cents (`$100`), other amounts with two
 * decimals (`$12.50`). It only places the decimal point in the digits the
 * reader returned; it never computes a price.
 */
export function formatUsd(cents: number): string {
  const [dollars, rest] = dollarsAndCents(cents, "formatUsd");
  return rest === "00" ? `$${dollars}` : `$${dollars}.${rest}`;
}

/** Shows an amount of cents always with two decimals (`$175.00`), as the
 * admin area does (F-11 AC-004, screens 01 and 13). */
export function formatDollars(cents: number): string {
  const [dollars, rest] = dollarsAndCents(cents, "formatDollars");
  return `$${dollars}.${rest}`;
}

/** An amount of cents as a field of an admin form holds it (`1250.00`):
 * two decimals, no "$" and no commas, so it is saved again as typed
 * (F-11 AC-017, screens 01 and 13). */
export function dollarsText(cents: number): string {
  const [dollars, rest] = dollarsAndCents(cents, "dollarsText");
  return `${dollars.replaceAll(",", "")}.${rest}`;
}
