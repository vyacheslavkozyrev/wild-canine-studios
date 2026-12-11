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

/** Every request, newest first, with its release summary. */
export async function storedBookingRequests() {
  const result = await listBookingRequests({
    repositories: contentRepositories(),
  });
  if (result.ok) return result.value;
  throw new BookingReadError("unavailable");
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
