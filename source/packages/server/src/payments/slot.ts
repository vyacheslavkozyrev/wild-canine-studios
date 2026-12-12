import {
  setSlotStatus,
  type BookingDocument,
  type HolidayDateDocument,
} from "@wcs/core";
import type { Revalidate } from "../content/change.js";
import { HOLIDAY_TAG } from "../content/tags.js";
import type { Repositories } from "../repositories/types.js";

// Frees the holiday slot a booking held, after the booking's new state is
// stored (decline, expiry, cancel). The date is written with its version, so a
// change by someone else is read again; a slot already free counts as freed.

const ATTEMPTS = 3;

/** Returns true when the slot is free at the end; never throws. */
export async function freeBookingSlot(
  slot: NonNullable<BookingDocument["holidaySlot"]>,
  repositories: Pick<Repositories, "holidayDates">,
  revalidate?: Revalidate,
): Promise<boolean> {
  try {
    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
      const found = await repositories.holidayDates.get(slot.holidayDateId);
      if (!found.ok) return false;
      const date: HolidayDateDocument | null = found.value;
      if (date === null) return true;
      if (
        date.slots.find((s) => s.startTime === slot.startTime)?.status ===
        "free"
      ) {
        return true;
      }
      const freed = setSlotStatus(date, slot.startTime, "free");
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
