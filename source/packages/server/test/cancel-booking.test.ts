import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type PaymentDocument,
  DEFAULT_PRICING_SETTINGS,
  LAUNCH_SERVICES,
  PRICING_SETTINGS_ID,
  STUDIO,
  STUDIO_SETTINGS_ID,
  type Service,
} from "@wcs/core";
import {
  cancelByClient,
  cancelByStudio,
  createFakePaymentGateway,
  handleStripeEvent,
  createUnconfiguredGateway,
  type FakePaymentGateway,
  createInMemoryReleaseCopyQueue,
  createMemoryRepositories,
  createRequestGuard,
  requestSession,
  type SessionReceipt,
} from "../src/index";
import { publishReleaseTexts } from "./release-setup";

const [, , standard] = LAUNCH_SERVICES as [Service, Service, Service];
const now = new Date("2026-12-03T18:00:00Z");
const at = now.toISOString();
const later = "2026-12-12T16:00:00.000Z";
const depositAt = "2026-12-04T18:00:00.000Z";

const request = (language: "en" | "es" = "en") => ({
  serviceId: standard.id,
  client: { name: "Ann Lee", email: "ann@x.com", phone: "+1 847 555 0100" },
  location: "Elm Park",
  pets: [{ name: "Rex", breed: "Beagle", age: "3" }],
  preferredChoices: [{ date: "2026-12-12", band: "morning" }],
  language,
  adultConfirmed: true,
  rulesAccepted: true,
  rulesTextVersion: "v0.1",
  release: {
    choice: "pet_only",
    partnerSharing: { share: false },
    releaseTextVersion: "v0.1",
  },
  signature: { fullName: "Ann Lee", consent: true },
  childrenFirstNames: [],
  otherAdults: [],
});

async function setup(language: "en" | "es" = "en") {
  const repositories = createMemoryRepositories();
  await repositories.services.put({
    ...standard,
    type: "service",
    updatedAt: at,
  });
  await repositories.pricingSettings.put({
    ...DEFAULT_PRICING_SETTINGS,
    id: PRICING_SETTINGS_ID,
    type: "pricingSettings",
    updatedAt: at,
  });
  await repositories.studioSettings.put({
    ...STUDIO,
    id: STUDIO_SETTINGS_ID,
    type: "studioSettings",
    siteUrl: "https://site.test",
    updatedAt: at,
  } as never);
  await publishReleaseTexts(repositories);
  let n = 0;
  const stored = await requestSession(request(language), {
    repositories,
    guard: createRequestGuard<SessionReceipt>(() => now),
    queue: createInMemoryReleaseCopyQueue(),
    address: "198.51.100.1",
    now,
    newId: () => `id-${++n}`,
  });
  expect(stored.ok).toBe(true);
  const list = await repositories.bookings.list();
  const booking = list.ok ? list.value[0] : undefined;
  if (booking === undefined) throw new Error("setup");
  const sendEmail = vi.fn(
    async (input: {
      key: string;
      language: string;
      to: string;
      data: Record<string, string>;
    }): Promise<{ ok: true } | { ok: false; reason: "rejected" }> => {
      void input;
      return { ok: true };
    },
  );
  const context = { repositories, email: { sendEmail } as never, now };
  return { repositories, booking, sendEmail, context };
}

const deposit: PaymentDocument = {
  id: "pay-1",
  type: "payment",
  bookingId: "",
  kind: "deposit",
  stripeCheckoutSessionId: "cs_1",
  stripePaymentIntentId: "pi_1",
  stripeEventIds: ["evt_1"],
  amountCents: 2000,
  status: "succeeded",
  at: depositAt,
  createdAt: depositAt,
  updatedAt: depositAt,
};

afterEach(() => vi.restoreAllMocks());

const holidayDate = {
  id: "h1",
  type: "holidayDate",
  date: "2026-12-24",
  deliveryDate: "2026-12-30",
  published: true,
  slots: [{ startTime: "10:00", endTime: "11:00", status: "booked" }],
  version: 1,
  updatedAt: at,
} as never;

/** A confirmed booking with its succeeded deposit, optionally on a booked holiday slot. */
async function confirmed(
  options: { holiday?: boolean; language?: "en" | "es" } = {},
) {
  const s = await setup(options.language);
  const rest = { ...s.booking };
  if (options.holiday) {
    delete rest.preferredChoices;
    await s.repositories.holidayDates.put(holidayDate);
  }
  const booking = {
    ...rest,
    status: "confirmed" as const,
    agreedTime: later,
    depositPaymentId: deposit.id,
    ...(options.holiday && {
      holidaySlot: { holidayDateId: "h1", startTime: "10:00" },
    }),
  };
  await s.repositories.bookings.put(booking);
  await s.repositories.payments.put({ ...deposit, bookingId: booking.id });
  const gateway: FakePaymentGateway = createFakePaymentGateway();
  return {
    ...s,
    booking,
    gateway,
    studio: { ...s.context, gateway },
  };
}

const slotStatus = async (
  repositories: Awaited<ReturnType<typeof setup>>["repositories"],
) => {
  const date = await repositories.holidayDates.get("h1");
  return date.ok ? date.value?.slots[0]?.status : undefined;
};

describe("cancelByClient", () => {
  it("F-16 AC-030 cancels, keeps the deposit, frees a booked slot and sends the email", async () => {
    const { repositories, booking, sendEmail, context } = await confirmed({
      holiday: true,
      language: "es",
    });
    const result = await cancelByClient(
      booking.id,
      { note: " llamó " },
      context,
    );
    expect(result.ok).toBe(true);
    const stored = await repositories.bookings.get(booking.id);
    expect(stored.ok && stored.value).toMatchObject({
      status: "cancelled_by_client",
      cancellationNote: "llamó",
    });
    expect(await slotStatus(repositories)).toBe("free");
    const payments = await repositories.payments.listByBooking(booking.id);
    expect(payments.ok && payments.value.map((p) => p.kind)).toEqual([
      "deposit",
    ]);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0]?.[0]).toMatchObject({
      key: "booking-cancelled-by-client",
      language: "es",
      to: "ann@x.com",
      data: { clientName: "Ann Lee", petName: "Rex" },
    });
    expect(sendEmail.mock.calls[0]?.[0].data.sessionDate).toContain(
      "diciembre",
    );
  });

  it("F-16 AC-034 takes no note over 500 characters and refuses another state", async () => {
    const { repositories, booking, sendEmail, context } = await confirmed();
    const long = await cancelByClient(
      booking.id,
      { note: "x".repeat(501) },
      context,
    );
    expect(long).toMatchObject({ ok: false, error: { code: "too_long" } });
    await repositories.bookings.put({ ...booking, status: "gallery_open" });
    const wrong = await cancelByClient(booking.id, {}, context);
    expect(wrong).toMatchObject({
      ok: false,
      error: { code: "transition_not_allowed" },
    });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("F-16 AC-034 answers not_found for an unknown booking", async () => {
    const { context } = await confirmed();
    expect(await cancelByClient("nope", {}, context)).toMatchObject({
      ok: false,
      error: { code: "not_found" },
    });
  });

  it("F-16 AC-035 keeps the cancellation when the email is not sent, and reports a slot left booked", async () => {
    const { repositories, booking, sendEmail, context } = await confirmed({
      holiday: true,
    });
    sendEmail.mockResolvedValueOnce({ ok: false, reason: "rejected" });
    const result = await cancelByClient(booking.id, {}, context);
    expect(result).toMatchObject({
      ok: false,
      error: { code: "email_not_sent" },
    });
    const stored = await repositories.bookings.get(booking.id);
    expect(stored.ok && stored.value?.status).toBe("cancelled_by_client");

    const again = await confirmed({ holiday: true });
    vi.spyOn(again.repositories.holidayDates, "putIfVersion").mockResolvedValue(
      {
        ok: false,
        error: { code: "unavailable" },
      } as never,
    );
    const stuck = await cancelByClient(again.booking.id, {}, again.context);
    expect(stuck).toMatchObject({
      ok: false,
      error: { code: "slot_not_freed", emailSent: true },
    });
  });
});

describe("cancelByStudio", () => {
  it("F-16 AC-031 asks for the full refund, then cancels, frees the slot and sends the email", async () => {
    const { repositories, booking, gateway, sendEmail, studio } =
      await confirmed({
        holiday: true,
      });
    const result = await cancelByStudio(booking.id, { note: "ill" }, studio);
    expect(result.ok).toBe(true);
    expect(gateway.refunds).toHaveLength(1);
    expect(gateway.refunds[0]).toMatchObject({
      idempotencyKey: "refund-refund-pay-1",
      request: {
        paymentId: "refund-pay-1",
        paymentIntentId: "pi_1",
        amountCents: 2000,
      },
    });
    const stored = await repositories.bookings.get(booking.id);
    expect(stored.ok && stored.value).toMatchObject({
      status: "cancelled_by_studio",
      cancellationNote: "ill",
    });
    expect(await slotStatus(repositories)).toBe("free");
    expect(sendEmail.mock.calls[0]?.[0]).toMatchObject({
      key: "booking-cancelled-by-studio",
      language: "en",
    });
  });

  it("F-16 AC-033 records a pending refund payment that copies the payment intent", async () => {
    const { repositories, booking, studio } = await confirmed();
    await cancelByStudio(booking.id, {}, studio);
    const payment = await repositories.payments.get("refund-pay-1");
    expect(payment.ok && payment.value).toMatchObject({
      kind: "refund",
      status: "pending",
      bookingId: booking.id,
      stripePaymentIntentId: "pi_1",
      stripeRefundId: "re_fake_1",
      amountCents: 2000,
    });
    const found = await repositories.payments.listByPaymentIntent("pi_1");
    expect(found.ok && found.value.map((p) => p.id).sort()).toEqual([
      "pay-1",
      "refund-pay-1",
    ]);
  });

  it("F-16 AC-032 an unreachable Stripe leaves the refund pending and the retry keeps the key", async () => {
    const { repositories, booking, gateway, sendEmail, studio } =
      await confirmed({ holiday: true });
    gateway.failWith("unreachable");
    const failed = await cancelByStudio(booking.id, {}, studio);
    expect(failed).toMatchObject({
      ok: false,
      error: { code: "refund_failed" },
    });
    const kept = await repositories.bookings.get(booking.id);
    expect(kept.ok && kept.value?.status).toBe("confirmed");
    expect(await slotStatus(repositories)).toBe("booked");
    expect(sendEmail).not.toHaveBeenCalled();
    const payment = await repositories.payments.get("refund-pay-1");
    expect(payment.ok && payment.value?.status).toBe("pending");

    gateway.failWith(undefined);
    const retry = await cancelByStudio(booking.id, {}, studio);
    expect(retry.ok).toBe(true);
    expect(gateway.refunds.map((r) => r.idempotencyKey)).toEqual([
      "refund-refund-pay-1",
    ]);
    const listed = await repositories.payments.listByBooking(booking.id);
    expect(
      listed.ok && listed.value.filter((p) => p.kind === "refund"),
    ).toHaveLength(1);
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it("F-16 AC-032 a refused refund leaves everything unchanged and the retry is a new attempt with a new key", async () => {
    const { repositories, booking, gateway, sendEmail, studio } =
      await confirmed({ holiday: true });
    gateway.failWith("rejected");
    const failed = await cancelByStudio(booking.id, {}, studio);
    expect(failed).toMatchObject({
      ok: false,
      error: { code: "refund_failed" },
    });
    const kept = await repositories.bookings.get(booking.id);
    expect(kept.ok && kept.value?.status).toBe("confirmed");
    expect(await slotStatus(repositories)).toBe("booked");
    expect(sendEmail).not.toHaveBeenCalled();
    const first = await repositories.payments.get("refund-pay-1");
    expect(first.ok && first.value?.status).toBe("failed");

    gateway.failWith(undefined);
    const retry = await cancelByStudio(booking.id, {}, studio);
    expect(retry.ok).toBe(true);
    expect(gateway.refunds.map((r) => r.idempotencyKey)).toEqual([
      "refund-refund-pay-1-2",
    ]);
    const second = await repositories.payments.get("refund-pay-1-2");
    expect(second.ok && second.value).toMatchObject({
      kind: "refund",
      status: "pending",
      stripeRefundId: "re_fake_1",
    });
    const kept1 = await repositories.payments.get("refund-pay-1");
    expect(kept1.ok && kept1.value?.status).toBe("failed");
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it("F-16 AC-032 AC-033 a refund Stripe answers as failed is retried with a new idempotency key, which Stripe would not repeat", async () => {
    const { repositories, booking, gateway, sendEmail, studio } =
      await confirmed();
    gateway.answerRefundsWith("failed");
    const failed = await cancelByStudio(booking.id, {}, studio);
    expect(failed).toMatchObject({
      ok: false,
      error: { code: "refund_failed" },
    });
    const kept = await repositories.bookings.get(booking.id);
    expect(kept.ok && kept.value?.status).toBe("confirmed");
    expect(sendEmail).not.toHaveBeenCalled();

    gateway.answerRefundsWith("pending");
    const retry = await cancelByStudio(booking.id, {}, studio);
    expect(retry.ok).toBe(true);
    expect(gateway.refunds.map((r) => r.idempotencyKey)).toEqual([
      "refund-refund-pay-1",
      "refund-refund-pay-1-2",
    ]);
    const stored = await repositories.bookings.get(booking.id);
    expect(stored.ok && stored.value?.status).toBe("cancelled_by_studio");

    // A second failure moves on to a third attempt.
    const again = await confirmed();
    again.gateway.answerRefundsWith("failed");
    await cancelByStudio(again.booking.id, {}, again.studio);
    await cancelByStudio(again.booking.id, {}, again.studio);
    await cancelByStudio(again.booking.id, {}, again.studio);
    expect(again.gateway.refunds.map((r) => r.idempotencyKey)).toEqual([
      "refund-refund-pay-1",
      "refund-refund-pay-1-2",
      "refund-refund-pay-1-3",
    ]);
  });

  it("F-16 AC-033 the refund webhook finishes the pending new attempt, not the failed one", async () => {
    const { repositories, booking, gateway, studio } = await confirmed();
    gateway.answerRefundsWith("failed");
    await cancelByStudio(booking.id, {}, studio);
    gateway.answerRefundsWith("pending");
    await cancelByStudio(booking.id, {}, studio);
    const signed = gateway.signedWebhook({
      kind: "refund_updated",
      eventId: "evt_r2",
      refundId: "re_fake_2",
      paymentIntentId: "pi_1",
      amountCents: 2000,
      status: "succeeded",
    });
    const result = await handleStripeEvent(signed.rawBody, signed.signature, {
      repositories,
      gateway,
      email: studio.email,
      now,
    } as never);
    expect(result).toMatchObject({ status: "processed" });
    const first = await repositories.payments.get("refund-pay-1");
    const second = await repositories.payments.get("refund-pay-1-2");
    expect(first.ok && first.value?.status).toBe("failed");
    expect(second.ok && second.value?.status).toBe("succeeded");
  });

  it("F-16 AC-032 a retry after the refund was asked but the booking was not moved reuses the key", async () => {
    const { repositories, booking, gateway, studio } = await confirmed();
    vi.spyOn(repositories.bookings, "putIfStatus").mockResolvedValueOnce({
      ok: false,
      error: { code: "unavailable" },
    } as never);
    const first = await cancelByStudio(booking.id, {}, studio);
    expect(first).toMatchObject({ ok: false, error: { code: "unavailable" } });
    const retry = await cancelByStudio(booking.id, {}, studio);
    expect(retry.ok).toBe(true);
    expect(new Set(gateway.refunds.map((r) => r.idempotencyKey)).size).toBe(1);
    const payment = await repositories.payments.get("refund-pay-1");
    expect(payment.ok && payment.value?.stripeRefundId).toBe("re_fake_1");
  });

  it("F-16 AC-032 does not ask again for a refund that already succeeded", async () => {
    const { repositories, booking, gateway, studio } = await confirmed();
    await repositories.payments.put({
      ...deposit,
      id: "refund-pay-1",
      bookingId: booking.id,
      kind: "refund",
      stripeRefundId: "re_1",
      stripeEventIds: ["evt_r"],
    });
    const result = await cancelByStudio(booking.id, {}, studio);
    expect(result.ok).toBe(true);
    expect(gateway.refunds).toHaveLength(0);
  });

  it("F-16 AC-032 answers not_configured without a key, and touches nothing", async () => {
    const { repositories, booking, sendEmail, context } = await confirmed();
    const result = await cancelByStudio(
      booking.id,
      {},
      {
        ...context,
        gateway: createUnconfiguredGateway(),
      },
    );
    expect(result).toMatchObject({
      ok: false,
      error: { code: "not_configured" },
    });
    const stored = await repositories.bookings.get(booking.id);
    expect(stored.ok && stored.value?.status).toBe("confirmed");
    const payment = await repositories.payments.get("refund-pay-1");
    expect(payment.ok && payment.value).toBeNull();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("F-16 AC-032 fails when the deposit has no payment intent", async () => {
    const { repositories, booking, gateway, studio } = await confirmed();
    const { stripePaymentIntentId: dropped, ...bare } = deposit;
    void dropped;
    await repositories.payments.put({ ...bare, bookingId: booking.id });
    const result = await cancelByStudio(booking.id, {}, studio);
    expect(result).toMatchObject({
      ok: false,
      error: { code: "no_deposit_to_refund" },
    });
    expect(gateway.refunds).toHaveLength(0);
  });

  it.each(["requested", "awaiting_deposit", "cancelled_by_client"] as const)(
    "F-16 AC-034 refuses a %s booking before any Stripe call",
    async (status) => {
      const { repositories, booking, gateway, sendEmail, studio } =
        await confirmed();
      await repositories.bookings.put({ ...booking, status });
      const result = await cancelByStudio(booking.id, {}, studio);
      expect(result.ok).toBe(false);
      expect(gateway.refunds).toHaveLength(0);
      expect(gateway.checkouts).toHaveLength(0);
      const payment = await repositories.payments.get("refund-pay-1");
      expect(payment.ok && payment.value).toBeNull();
      expect(sendEmail).not.toHaveBeenCalled();
    },
  );

  it("F-16 AC-034 refuses a note over 500 characters before any Stripe call", async () => {
    const { booking, gateway, studio } = await confirmed();
    const result = await cancelByStudio(
      booking.id,
      { note: "x".repeat(501) },
      studio,
    );
    expect(result).toMatchObject({ ok: false, error: { code: "too_long" } });
    expect(gateway.refunds).toHaveLength(0);
  });

  it("F-16 AC-035 keeps the cancellation when the email fails, and reports a slot left booked", async () => {
    const { repositories, booking, sendEmail, studio } = await confirmed({
      holiday: true,
    });
    sendEmail.mockResolvedValueOnce({ ok: false, reason: "rejected" });
    vi.spyOn(repositories.holidayDates, "putIfVersion").mockResolvedValue({
      ok: false,
      error: { code: "unavailable" },
    } as never);
    const result = await cancelByStudio(booking.id, {}, studio);
    expect(result).toMatchObject({
      ok: false,
      error: { code: "slot_not_freed", emailSent: false },
    });
    const stored = await repositories.bookings.get(booking.id);
    expect(stored.ok && stored.value?.status).toBe("cancelled_by_studio");
  });
});
