import type { Cents, Id, PricingSettings, Service } from "./entities.js";
import { percentOfCents } from "./money.js";
import { err, ok, type FieldPath, type Result } from "./result.js";

// The catalog rules of the admin area (F-11 D2–D6, architecture decision 32).
// An error names the field in its path and a code, never the value.

/** The smallest service price, deposit and extra photo price (F-11 D3). */
export const MINIMUM_AMOUNT_CENTS: Cents = 100;

/** Dollars with at most two decimals: `175`, `175.5`, `175.00`. */
const DOLLARS = /^(\d+)(?:\.(\d{1,2}))?$/;

/**
 * Turns an amount typed in dollars into whole cents (F-11 D3). Surrounding
 * spaces are ignored; an empty text, a sign, letters, `$`, a comma or more than
 * two decimals is `invalid_amount`, and less than `minimumCents` (default
 * $1.00) is `below_minimum`.
 */
export function parseDollars(
  text: string,
  path?: FieldPath,
  minimumCents: Cents = MINIMUM_AMOUNT_CENTS,
): Result<Cents> {
  const match = DOLLARS.exec(text.trim());
  if (match === null) return err("invalid_amount", path);
  const dollars = Number(match[1]);
  const fraction = Number((match[2] ?? "").padEnd(2, "0"));
  const cents = dollars * 100 + fraction;
  if (!Number.isSafeInteger(cents)) return err("invalid_amount", path);
  if (cents < minimumCents) return err("below_minimum", path);
  return ok(cents);
}

/**
 * A service's price after the referral discount, the amount the deposit must
 * not exceed (F-11 D4): `priceCents` less its `percent` %, rounded as
 * `percentOfCents`.
 */
export function priceAfterReferralDiscount(
  priceCents: Cents,
  percent: number,
  path: { readonly cents?: FieldPath; readonly percent?: FieldPath } = {},
): Result<Cents> {
  const discount = percentOfCents(priceCents, percent, path);
  if (!discount.ok) return discount;
  return ok(priceCents - discount.value);
}

function bySortOrder(services: readonly Service[]): Service[] {
  return [...services].sort((a, b) => a.sortOrder - b.sortOrder);
}

/**
 * Checks the whole catalog against the pricing settings: every service,
 * active or not, keeps its price after the referral discount at or above the
 * deposit (F-11 D4), else `price_below_deposit` with the path
 * `["services", <id>, "priceCents"]` of the first such service in sort order;
 * and at least one service stays active (F-11 D5), else `last_active_service`
 * with the path `["services"]`.
 */
export function checkCatalog(
  services: readonly Service[],
  settings: PricingSettings,
): Result<readonly Service[]> {
  for (const service of bySortOrder(services)) {
    const path = ["services", service.id, "priceCents"];
    const discounted = priceAfterReferralDiscount(
      service.priceCents,
      settings.referralDiscountPercent,
      { cents: path, percent: ["referralDiscountPercent"] },
    );
    if (!discounted.ok) return discounted;
    if (discounted.value < settings.depositCents) {
      return err("price_below_deposit", path);
    }
  }
  if (!services.some((service) => service.active)) {
    return err("last_active_service", ["services"]);
  }
  return ok(services);
}

/** The id of a service whose name has no Latin letter or digit. */
const FALLBACK_ID = "service";

/**
 * Ids no service may have: the admin paths `/admin/services/new` (the add
 * page) and `/api/admin/services/order` (the order route) take them.
 */
const RESERVED_IDS: readonly Id[] = ["new", "order"];

/**
 * The id of a new service, made once from its English name (F-11 D2): lower
 * case, accents removed, the Latin letters and digits kept, words joined by
 * `-`; `service` when nothing is left; `-2`, `-3`… added when the id is taken
 * or reserved (`new`, `order`).
 */
export function serviceIdFromName(name: string, takenIds: Iterable<Id>): Id {
  const base =
    name
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || FALLBACK_ID;
  const taken = new Set([...RESERVED_IDS, ...takenIds]);
  if (!taken.has(base)) return base;
  let suffix = 2;
  while (taken.has(`${base}-${suffix}`)) suffix += 1;
  return `${base}-${suffix}`;
}

export interface ServiceSortOrder {
  readonly id: Id;
  readonly sortOrder: number;
}

/**
 * The sort orders 1, 2, 3… of the services in the order given (F-11 D6).
 * `orderedIds` must be exactly the stored ids, each once; anything else is
 * `invalid_order` with the path `["ids"]`.
 */
export function reorderServices(
  storedIds: readonly Id[],
  orderedIds: unknown,
): Result<readonly ServiceSortOrder[]> {
  if (
    !Array.isArray(orderedIds) ||
    orderedIds.length !== storedIds.length ||
    !orderedIds.every((id): id is Id => typeof id === "string")
  ) {
    return err("invalid_order", ["ids"]);
  }
  const ordered = new Set(orderedIds);
  if (
    ordered.size !== orderedIds.length ||
    !storedIds.every((id) => ordered.has(id))
  ) {
    return err("invalid_order", ["ids"]);
  }
  return ok(orderedIds.map((id, index) => ({ id, sortOrder: index + 1 })));
}
