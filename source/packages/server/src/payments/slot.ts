import {
  setSlotStatus,
  type BookingDocument,
  type HolidayDateDocument,
} from "@wcs/core";
import type { Revalidate } from "../content/change.js";
import { HOLIDAY_TAG } from "../content/tags.js";
import type { Repositories } from "../repositories/types.js";

// Frees the holiday slot a booking held, after the booking's new state is
// stored (decline, expiry, cancel), or books it after the deposit. The date is written with its version, so a
// change by someone else is read again; a slot already in the wanted state counts as done.

const ATTEMPTS = 3;

/** Returns true when the slot is free at the end; never throws. */
export function freeBookingSlot(
  slot: NonNullable<BookingDocument["holidaySlot"]>,
  repositories: Pick<Repositories, "holidayDates">,
  revalidate?: Revalidate,
): Promise<boolean> {
  return setBookingSlot(slot, "free", repositories, revalidate);
}

/** Books the held slot after the deposit; true when it is booked at the end. */
export function bookBookingSlot(
  slot: NonNullable<BookingDocument["holidaySlot"]>,
  repositories: Pick<Repositories, "holidayDates">,
  revalidate?: Revalidate,
): Promise<boolean> {
  return setBookingSlot(slot, "booked", repositories, revalidate);
}

async function setBookingSlot(
  slot: NonNullable<BookingDocument["holidaySlot"]>,
  target: "free" | "booked",
  repositories: Pick<Repositories, "holidayDates">,
  revalidate?: Revalidate,
): Promise<boolean> {
  try {
    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
      const found = await repositories.holidayDates.get(slot.holidayDateId);
      if (!found.ok) return false;
      const date: HolidayDateDocument | null = found.value;
      if (date === null) return target === "free";
      if (
        date.slots.find((s) => s.startTime === slot.startTime)?.status ===
        target
      ) {
        return true;
      }
      const freed = setSlotStatus(date, slot.startTime, target);
      if (!freed.ok) return false;
      const written = await repositories.holidayDates.putIfVersion(
        { ...date, slots: freed.value.slots },
        date.version,
      );
      if (written.ok) {
        try {
          await revalidate?.([HOLIDAY_TAG]);
        } catch {
          // The pages refresh on their own schedule; the slot change stands.
        }
        return true;
      }
      if (written.error.code !== "conflict") return false;
    }
    return false;
  } catch {
    return false;
  }
}
