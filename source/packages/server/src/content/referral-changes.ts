import { randomUUID } from "node:crypto";
import {
  computeAmountOwed,
  err,
  validatePayoutAmount,
  validatePayoutInput,
  validateReferralCode,
  validateReferrerInput,
  type DocumentTime,
  type Id,
  type PayoutDocument,
  type ReferrerDocument,
} from "@wcs/core";
import type {
  DocumentType,
  PolicyChangeResult,
  Repositories,
} from "../repositories/types.js";

// The change functions of the referrers and their payouts (F-13 AC-003,
// AC-004): each applies the `core` rules before writing through the
// repositories, so a refused change writes nothing. Referral data is never
// cached for the public site, so nothing is revalidated.

export type ReferralChangeResult<T> = PolicyChangeResult<T>;

export type ReferralChanges = ReturnType<typeof createReferralChanges>;

export function createReferralChanges(
  repositories: Repositories,
  newId: () => Id = randomUUID,
) {
  const { referrers, referralShares, payouts } = repositories;

  /** Runs a change, reporting a throw as `unavailable`. */
  async function guarded<T>(
    documentType: DocumentType,
    run: () => Promise<ReferralChangeResult<T>>,
  ): Promise<ReferralChangeResult<T>> {
    try {
      return await run();
    } catch {
      return { ok: false, error: { code: "unavailable", documentType } };
    }
  }

  const idOf = (input: unknown): unknown =>
    typeof input === "object" && input !== null && "id" in input
      ? input.id
      : undefined;

  return {
    /**
     * Adds a referrer when `input` has no `id`; otherwise edits the stored one
     * (`not_found` when there is none). The code is unique among all referrers
     * and stored upper case.
     */
    saveReferrer: (
      input: unknown,
      now: DocumentTime,
    ): Promise<ReferralChangeResult<ReferrerDocument>> =>
      guarded("referrer", async () => {
        const id = idOf(input);
        if (id !== undefined && typeof id !== "string") {
          return err("invalid_input", ["id"]);
        }
        const checked = validateReferrerInput(input);
        if (!checked.ok) return checked;
        if (id !== undefined) {
          const found = await referrers.get(id);
          if (!found.ok) return found;
          if (found.value === null) return err("not_found");
        }
        const all = await referrers.list();
        if (!all.ok) return all;
        const code = validateReferralCode(checked.value.code, all.value, id);
        if (!code.ok) return code;
        return referrers.put({
          ...checked.value,
          code: code.value,
          id: id ?? newId(),
          type: "referrer",
          updatedAt: now,
        });
      }),

    /**
     * Records a payout made outside the site. It may not exceed what is owed
     * (earned shares minus earlier payouts); a turned-off referrer is paid
     * too. Payouts are only added, never changed (F-13 D4).
     */
    recordPayout: (
      referrerId: Id,
      input: unknown,
      now: DocumentTime,
    ): Promise<ReferralChangeResult<PayoutDocument>> =>
      guarded("payout", async () => {
        const found = await referrers.get(referrerId);
        if (!found.ok) return found;
        if (found.value === null) return err("not_found");
        const checked = validatePayoutInput(input);
        if (!checked.ok) return checked;
        const shares = await referralShares.listByReferrer(referrerId);
        if (!shares.ok) return shares;
        const paid = await payouts.listByReferrer(referrerId);
        if (!paid.ok) return paid;
        const owed = computeAmountOwed(referrerId, shares.value, paid.value);
        if (!owed.ok) return owed;
        const amount = validatePayoutAmount(
          checked.value.amountCents,
          owed.value,
        );
        if (!amount.ok) return amount;
        return payouts.append({
          id: newId(),
          type: "payout",
          referrerId,
          amountCents: amount.value,
          paidAt: checked.value.date,
          ...(checked.value.note === undefined
            ? {}
            : { note: checked.value.note }),
          updatedAt: now,
        });
      }),
  };
}
