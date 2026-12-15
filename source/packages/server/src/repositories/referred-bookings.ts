import type {
  BookingRepository,
  OrderRepository,
  ReferredBookingReader,
} from "./types.js";

/**
 * The referred bookings of F-13, read from the bookings that carry a referral (F-14), each with
 * the time its order was paid (F-19).
 */
export const createReferredBookingReader = (
  bookings: BookingRepository,
  orders: OrderRepository,
): ReferredBookingReader => ({
  async listByReferrer(referrerId) {
    const listed = await bookings.listByReferrer(referrerId);
    if (!listed.ok) return listed;
    const value = [];
    for (const booking of listed.value) {
      const order = await orders.getByBooking(booking.id);
      if (!order.ok) return order;
      const paidAt =
        order.value?.status === "paid" ? order.value.paidAt : undefined;
      value.push({
        id: booking.id,
        status: booking.status,
        requestedAt: booking.createdAt,
        serviceName: booking.terms.name.en,
        ...(paidAt !== undefined && { paidAt }),
      });
    }
    return { ok: true, value };
  },
});
