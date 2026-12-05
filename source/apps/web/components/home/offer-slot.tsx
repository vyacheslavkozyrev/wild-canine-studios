import type { ReactNode } from "react";

// The place of the holiday offer on the home page (F-06 AC-009), between the
// intro and "Our work". It renders nothing while no offer is given (no
// heading, box or landmark); F-11 gives it the offer.
export function OfferSlot({ offer }: { offer?: ReactNode }) {
  return offer ?? null;
}
