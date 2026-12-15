import type { BookingTerms, OrderTotals } from "./entities.js";
import { isWholeCents } from "./money.js";
import { countExtraPhotos } from "./order-total.js";
import { err, ok, type Result } from "./result.js";

export type OrderLine =
  | { readonly kind: "service"; readonly cents: number }
  | {
      readonly kind: "discount";
      readonly cents: number;
      readonly percent: number;
    }
  | {
      readonly kind: "extras";
      readonly cents: number;
      readonly count: number;
      readonly unitCents: number;
    }
  | { readonly kind: "deposit"; readonly cents: number }
  | { readonly kind: "balance"; readonly cents: number };

/**
 * The lines of the order summary, in the order shown (F-19 D5): service,
 * discount (only for a referred booking), extras (only when there are any),
 * deposit credited and the balance. Amounts are positive cents; the page
 * decides the sign it shows. The lines come from the totals, none is
 * recomputed here.
 */
export function orderLines(
  terms: Pick<
    BookingTerms,
    "photoCount" | "extraPhotoCents" | "referralDiscountPercent"
  >,
  totals: OrderTotals,
  referred: boolean,
  selectedPhotoCount: number,
): Result<readonly OrderLine[]> {
  const amounts = [
    totals.serviceCents,
    totals.referralDiscountCents,
    totals.depositCreditedCents,
    totals.extrasCents,
    totals.balanceCents,
  ];
  if (!amounts.every(isWholeCents)) return err("invalid_amount", ["totals"]);
  const extras = countExtraPhotos(terms.photoCount, selectedPhotoCount);
  if (!extras.ok) return extras;
  const lines: OrderLine[] = [{ kind: "service", cents: totals.serviceCents }];
  if (referred) {
    lines.push({
      kind: "discount",
      cents: totals.referralDiscountCents,
      percent: terms.referralDiscountPercent,
    });
  }
  if (extras.value > 0) {
    lines.push({
      kind: "extras",
      cents: totals.extrasCents,
      count: extras.value,
      unitCents: terms.extraPhotoCents,
    });
  }
  lines.push(
    { kind: "deposit", cents: totals.depositCreditedCents },
    { kind: "balance", cents: totals.balanceCents },
  );
  return ok(lines);
}
