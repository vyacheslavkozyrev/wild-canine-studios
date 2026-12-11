import { randomUUID } from "node:crypto";
import {
  canUnpublishOrDelete,
  closeSlot,
  err,
  planHolidayDateSave,
  reopenSlot,
  type HolidayDateDocument,
  type Id,
} from "@wcs/core";
import type { Revalidate } from "./change.js";
import { HOLIDAY_TAG } from "./tags.js";
import type {
  PolicyChangeResult,
  Repositories,
} from "../repositories/types.js";

// The change functions of the holiday dates (F-12 AC-003 to AC-006, AC-023):
// each applies the `core` rules to the stored date and writes through the
// repository, so a refused change writes nothing and revalidates nothing. A
// success revalidates the `holidays` tag only.

export type HolidayChangeResult<T> = PolicyChangeResult<T>;

export type HolidayChanges = ReturnType<typeof createHolidayChanges>;

export function createHolidayChanges(
  repositories: Repositories,
  revalidate: Revalidate,
  newId: () => Id = randomUUID,
) {
  const { holidayDates } = repositories;

  async function write(
    document: HolidayDateDocument,
  ): Promise<HolidayChangeResult<HolidayDateDocument>> {
    const written = await holidayDates.put(document);
    if (!written.ok) return written;
    await revalidate([HOLIDAY_TAG]);
    return written;
  }

  async function stored(
    id: Id,
  ): Promise<HolidayChangeResult<HolidayDateDocument>> {
    const found = await holidayDates.get(id);
    if (!found.ok) return found;
    return found.value === null
      ? err("not_found")
      : { ok: true, value: found.value };
  }

  return {
    /** Adds a date when `input` has no `id`; otherwise edits the stored one. */
    async saveHolidayDate(
      input: unknown,
      now: Date,
    ): Promise<HolidayChangeResult<HolidayDateDocument>> {
      const id =
        typeof input === "object" && input !== null && "id" in input
          ? input.id
          : undefined;
      let current: HolidayDateDocument | null = null;
      if (id !== undefined) {
        if (typeof id !== "string") return err("invalid_input", ["id"]);
        const found = await stored(id);
        if (!found.ok) return found;
        current = found.value;
      }
      const all = await holidayDates.list();
      if (!all.ok) return all;
      const planned = planHolidayDateSave(current, input, all.value, {
        id: newId(),
        now,
      });
      if (!planned.ok) return planned;
      return write(planned.value);
    },

    async deleteHolidayDate(id: Id): Promise<HolidayChangeResult<null>> {
      const found = await stored(id);
      if (!found.ok) return found;
      const allowed = canUnpublishOrDelete(found.value);
      if (!allowed.ok) return allowed;
      const deleted = await holidayDates.delete(id);
      if (!deleted.ok) return deleted;
      await revalidate([HOLIDAY_TAG]);
      return deleted;
    },

    /** Closes (`closed`) or reopens the slot that starts at `startTime`. */
    async setHolidaySlotClosed(
      id: Id,
      startTime: string,
      closed: boolean,
      now: Date,
    ): Promise<HolidayChangeResult<HolidayDateDocument>> {
      const found = await stored(id);
      if (!found.ok) return found;
      const changed = (closed ? closeSlot : reopenSlot)(
        found.value,
        startTime,
        now,
      );
      if (!changed.ok) return changed;
      return write(changed.value);
    },
  };
}
