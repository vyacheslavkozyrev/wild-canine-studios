import type { BookingRepository, ReferredBookingReader } from "./types.js";

/** The referred bookings of F-13, read from the bookings that carry a referral (F-14). */
export const createReferredBookingReader = (
  bookings: BookingRepository,
): ReferredBookingReader => ({
  async listByReferrer(referrerId) {
    const listed = await bookings.listByReferrer(referrerId);
    if (!listed.ok) return listed;
    return {
      ok: true,
      value: listed.value.map((booking) => ({
        id: booking.id,
        status: booking.status,
        requestedAt: booking.createdAt,
        serviceName: booking.terms.name.en,
      })),
    };
  },
});
