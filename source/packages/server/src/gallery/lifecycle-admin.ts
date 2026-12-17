import type {
  BookingDocument,
  GalleryDocument,
  GalleryReminderKind,
  GalleryReminderState,
  PaymentDocument,
} from "@wcs/core";
import type { Repositories } from "../repositories/types.js";

// The admin's read of a booking's gallery lifecycle (F-21 AC-045 to AC-048):
// the dates, the status, the restoring payments and the reminder history. The
// route that calls it admits only the signed-in admin. A reminder row carries
// no email address, and nothing here logs. A booking whose photos were deleted
// exposes no photo and no preview: only the date they were deleted.

export type GalleryLifecycleStatus =
  "open" | "closed" | "restored" | "photos_deleted";

/** The lifecycle fields of one gallery, as the bookings list shows them (AC-047). */
export interface GalleryLifecycleSummary {
  readonly status: GalleryLifecycleStatus;
  readonly closesAt: string;
  readonly deleteAfter: string;
  readonly reopenedUntil?: string;
  readonly photosDeletedAt?: string;
}

export interface RestoringPaymentView {
  readonly id: string;
  readonly amountCents: number;
  readonly status: PaymentDocument["status"];
  readonly at: string;
  /** Why the payment is owed back, while no refund is pending or done (AC-046). */
  readonly needsRefund?: "gallery_open" | "photos_deleted";
}

export interface ReminderHistoryView {
  readonly kind: GalleryReminderKind;
  readonly forDate: string;
  readonly state: GalleryReminderState;
  readonly reason?: string;
  readonly at: string;
}

export interface GalleryLifecycleView extends GalleryLifecycleSummary {
  readonly publishedAt: string;
  readonly restoringPayments: readonly RestoringPaymentView[];
  readonly reminders: readonly ReminderHistoryView[];
}

export type GalleryLifecycleResult =
  | { readonly ok: true; readonly value: GalleryLifecycleView | null }
  | { readonly ok: false; readonly error: "not_found" | "unavailable" };

/** open, closed, restored (open after a restoring) or photos deleted. */
export function lifecycleSummaryOf(
  gallery: GalleryDocument,
  booking: Pick<BookingDocument, "status">,
): GalleryLifecycleSummary {
  const status: GalleryLifecycleStatus =
    gallery.photosDeletedAt !== undefined
      ? "photos_deleted"
      : booking.status === "closed"
        ? "closed"
        : gallery.reopenedUntil !== undefined
          ? "restored"
          : "open";
  return {
    status,
    closesAt: gallery.closesAt,
    deleteAfter: gallery.deleteAfter,
    ...(gallery.reopenedUntil !== undefined && {
      reopenedUntil: gallery.reopenedUntil,
    }),
    ...(gallery.photosDeletedAt !== undefined && {
      photosDeletedAt: gallery.photosDeletedAt,
    }),
  };
}

/**
 * The lifecycle of a booking's gallery; `value` is `null` for a booking
 * without a published gallery. An unknown booking is `not_found`.
 */
export async function readGalleryLifecycle(
  bookingId: string,
  context: { readonly repositories: Repositories },
): Promise<GalleryLifecycleResult> {
  const { repositories } = context;
  try {
    const booking = await repositories.bookings.get(bookingId);
    if (!booking.ok) return { ok: false, error: "unavailable" };
    if (booking.value === null) return { ok: false, error: "not_found" };
    const gallery = await repositories.galleries.getByBooking(bookingId);
    if (!gallery.ok) return { ok: false, error: "unavailable" };
    if (gallery.value === null) return { ok: true, value: null };
    const payments =
      await repositories.payments.listRestoringByBooking(bookingId);
    if (!payments.ok) return { ok: false, error: "unavailable" };
    const restoringPayments: RestoringPaymentView[] = [];
    for (const payment of payments.value) {
      const owed =
        payment.needsRefund !== undefined &&
        !(await refundStarted(payment, repositories));
      restoringPayments.push({
        id: payment.id,
        amountCents: payment.amountCents,
        status: payment.status,
        at: payment.at,
        ...(owed && payment.needsRefund !== undefined
          ? { needsRefund: payment.needsRefund }
          : {}),
      });
    }
    return {
      ok: true,
      value: {
        ...lifecycleSummaryOf(gallery.value, booking.value),
        publishedAt: gallery.value.publishedAt,
        restoringPayments,
        reminders: (gallery.value.reminders ?? []).map((reminder) => ({
          kind: reminder.kind,
          forDate: reminder.forDate,
          state: reminder.state,
          ...(reminder.reason !== undefined && { reason: reminder.reason }),
          at: reminder.at,
        })),
      },
    };
  } catch {
    return { ok: false, error: "unavailable" };
  }
}

/** True when a later refund of the payment is pending or succeeded. */
async function refundStarted(
  payment: PaymentDocument,
  repositories: Repositories,
): Promise<boolean> {
  if (payment.stripePaymentIntentId === undefined) return false;
  const related = await repositories.payments.listByPaymentIntent(
    payment.stripePaymentIntentId,
  );
  if (!related.ok) throw new Error("unavailable");
  return related.value.some(
    (other) =>
      other.kind === "refund" &&
      (other.status === "pending" || other.status === "succeeded"),
  );
}
