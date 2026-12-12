import { filterStatuses, BOOKING_FILTERS, type BookingFilter } from "@wcs/core";
import {
  bookingDetail,
  createAgreementStore,
  listBookingRequests,
  type AgreementStore,
} from "@wcs/server";
import { contentRepositories } from "./content";

// The admin's reads of the booking requests and their releases (F-15 AC-029,
// AC-030), read fresh, never cached. Server code only. An unreadable store
// throws a `BookingReadError`; the page shows its message. Nothing is logged:
// an error holds a code and no client data.

export class BookingReadError extends Error {
  constructor(readonly code: "unavailable") {
    super(`booking read failed: ${code}`);
  }
}

/** The store of the signed copies, or one with no copy when none is set up
 * (a local run before the folder is set): the page then says "PDF not made
 * yet". */
function copyStore(): Pick<AgreementStore, "downloadUrl"> {
  try {
    return createAgreementStore(process.env);
  } catch {
    return { downloadUrl: async () => ({ ok: false, error: "unavailable" }) };
  }
}

/** The requests of a filter, newest first within their groups, with the
 * count of every filter taken from one read of all of them (F-16 AC-001). */
export async function storedBookingList(filter: BookingFilter) {
  const repositories = contentRepositories();
  const now = new Date();
  const [shown, all] = await Promise.all([
    listBookingRequests({ repositories }, { filter, now }),
    listBookingRequests({ repositories }, { filter: "all", now }),
  ]);
  if (!shown.ok || !all.ok) throw new BookingReadError("unavailable");
  const counts = Object.fromEntries(
    BOOKING_FILTERS.map((name) => {
      const statuses = filterStatuses(name);
      return [
        name,
        statuses === undefined
          ? all.value.length
          : all.value.filter((row) => statuses.includes(row.status)).length,
      ];
    }),
  ) as Record<BookingFilter, number>;
  return { rows: shown.value, total: all.value.length, counts };
}

/** One request with its signers; `null` for an id not stored. */
export async function storedBookingDetail(id: string) {
  const result = await bookingDetail(id, {
    repositories: contentRepositories(),
    store: copyStore(),
    now: new Date(),
  });
  if (result.ok) return result.value;
  if (result.error === "not_found") return null;
  throw new BookingReadError("unavailable");
}
