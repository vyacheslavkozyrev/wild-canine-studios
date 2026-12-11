import {
  currentHolidayOffer,
  freeSlotsOfOffer,
  type CalendarDate,
  type FreeHolidayDate,
  type HolidayDateDocument,
} from "@wcs/core";
import type { Repositories } from "../repositories/types.js";
import { fail, guarded, required, type ReadResult } from "./read-result.js";

// The read functions of the holiday dates (F-12 AC-009, AC-019, AC-024). The
// caller passes the time; nothing here reads a clock. The public readers
// return no slot status and no client data.

/** A date of the public offer: the day and the time windows of its sessions. */
export interface OfferedHolidayDate {
  readonly id: string;
  readonly date: CalendarDate;
  readonly windows: readonly { startTime: string; endTime: string }[];
  readonly deliveryDate: CalendarDate;
}

export interface PublicHolidayOffer {
  readonly dates: readonly OfferedHolidayDate[];
  /** The latest delivery date among the offered dates. */
  readonly deliveryDate: CalendarDate;
}

export interface AdminHolidayReader {
  /** Every date, published or not, in date order. */
  holidayDates(): Promise<ReadResult<readonly HolidayDateDocument[]>>;
  holidayDate(id: string): Promise<ReadResult<HolidayDateDocument>>;
}

export interface PublicHolidayReader {
  /** The published dates not yet past, or `null` when there are none. */
  currentHolidayOffer(
    now: Date,
  ): Promise<ReadResult<PublicHolidayOffer | null>>;
  /** The free slots of the offered dates that have not started. */
  freeHolidaySlots(now: Date): Promise<ReadResult<readonly FreeHolidayDate[]>>;
}

export function createAdminHolidayReader(
  repositories: Repositories,
): AdminHolidayReader {
  const { holidayDates } = repositories;
  return {
    // The repository lists by date, then by id.
    holidayDates: () => guarded("holidayDate", () => holidayDates.list()),
    holidayDate: (id) => required("holidayDate", () => holidayDates.get(id)),
  };
}

export function createPublicHolidayReader(
  repositories: Repositories,
): PublicHolidayReader {
  const { holidayDates } = repositories;

  async function offer(now: Date) {
    const stored = await guarded("holidayDate", () => holidayDates.list());
    if (!stored.ok) return stored;
    const current = currentHolidayOffer(stored.value, now);
    // A stored date `core` cannot place on the calendar is a broken store.
    if (!current.ok) return fail("invalid_document", "holidayDate");
    return { ok: true as const, value: current.value };
  }

  return {
    currentHolidayOffer: async (now) => {
      const current = await offer(now);
      if (!current.ok) return current;
      if (current.value === null) return { ok: true, value: null };
      return {
        ok: true,
        value: {
          deliveryDate: current.value.deliveryDate,
          dates: current.value.dates.map((d) => ({
            id: d.id,
            date: d.date,
            windows: d.slots.map(({ startTime, endTime }) => ({
              startTime,
              endTime,
            })),
            deliveryDate: d.deliveryDate,
          })),
        },
      };
    },
    freeHolidaySlots: async (now) => {
      const current = await offer(now);
      if (!current.ok) return current;
      if (current.value === null) return { ok: true, value: [] };
      const free = freeSlotsOfOffer(current.value, now);
      if (!free.ok) return fail("invalid_document", "holidayDate");
      return free;
    },
  };
}
