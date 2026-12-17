import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_PRICING_SETTINGS,
  LAUNCH_SERVICES,
  PRICING_SETTINGS_ID,
  STUDIO,
  STUDIO_SETTINGS_ID,
  type Service,
} from "@wcs/core";
import {
  approveBooking,
  bookingDetail,
  handleStripeEvent,
  createFakePaymentGateway,
  createUnconfiguredGateway,
  type GatewayEvent,
  createInMemoryReleaseCopyQueue,
  createMemoryRepositories,
  createRequestGuard,
  requestSession,
  type SessionReceipt,
} from "../src/index";
import { createMemoryAgreementStore } from "../src/release/agreement-store";
import { publishReleaseTexts } from "./release-setup";

const [, , standard] = LAUNCH_SERVICES as [Service, Service, Service];
const now = new Date("2026-12-03T18:00:00Z");
const at = now.toISOString();
const later = "2026-12-12T16:00:00.000Z";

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

afterEach(() => vi.restoreAllMocks());

const holidayDate = {
  id: "h1",
  type: "holidayDate",
  date: "2026-12-24",
  deliveryDate: "2026-12-30",
  published: true,
  slots: [{ startTime: "10:00", endTime: "11:00", status: "held" }],
  version: 1,
  updatedAt: at,
} as never;

async function approvedSetup(language: "en" | "es" = "en") {
  const s = await setup(language);
  const result = await approveBooking(
    s.booking.id,
    { agreedTime: later },
    s.context,
  );
  expect(result.ok).toBe(true);
  s.sendEmail.mockClear();
  const gateway = createFakePaymentGateway();
  let n = 0;
  const hook = (
    event: GatewayEvent,
    override: Partial<Parameters<typeof handleStripeEvent>[2]> = {},
  ) => {
    const { rawBody, signature } = gateway.signedWebhook(event);
    return handleStripeEvent(rawBody, signature, {
      repositories: s.repositories,
      gateway,
      email: s.context.email,
      now,
      newId: () => `pay-${++n}`,
      ...override,
    });
  };
  const get = async () => {
    const found = await s.repositories.bookings.get(s.booking.id);
    if (!found.ok || found.value === null) throw new Error("booking");
    return found.value;
  };
  const paid = (extra: object = {}): GatewayEvent => ({
    kind: "checkout_completed",
    eventId: "evt_1",
    sessionId: "cs_1",
    paymentIntentId: "pi_1",
    bookingId: s.booking.id,
    amountCents: s.booking.terms.depositCents,
    currency: "usd",
    paid: true,
    ...extra,
  });
  const payments = async () => {
    const listed = await s.repositories.payments.listByBooking(s.booking.id);
    return listed.ok ? listed.value : [];
  };
  const setStatus = async (status: string) =>
    s.repositories.bookings.put({ ...(await get()), status } as never);
  return { ...s, gateway, hook, get, paid, payments, setStatus };
}

describe("handleStripeEvent, deposit", () => {
  it("F-16 AC-020 confirms a booking awaiting the deposit and records the payment", async () => {
    const t = await approvedSetup();
    expect(await t.hook(t.paid())).toEqual({
      status: "processed",
      outcome: "confirmed",
    });
    const booking = await t.get();
    const [payment] = await t.payments();
    expect(booking.status).toBe("confirmed");
    expect(booking.depositPaymentId).toBe(payment?.id);
    expect(payment).toMatchObject({
      kind: "deposit",
      status: "succeeded",
      amountCents: t.booking.terms.depositCents,
      stripeCheckoutSessionId: "cs_1",
      stripePaymentIntentId: "pi_1",
      stripeEventIds: ["evt_1"],
    });
  });

  it("F-21 AC-023 a restoring session is never taken for the deposit", async () => {
    const t = await approvedSetup();
    expect(await t.hook(t.paid({ paymentKind: "restoring" }))).toEqual({
      status: "ignored",
    });
    expect((await t.get()).status).toBe("awaiting_deposit");
    expect(await t.payments()).toEqual([]);
  });

  it("F-16 AC-020 books the held holiday slot with the confirmation", async () => {
    const t = await approvedSetup();
    await t.repositories.holidayDates.put(holidayDate);
    await t.repositories.bookings.put({
      ...(await t.get()),
      holidaySlot: { holidayDateId: "h1", startTime: "10:00" },
    });
    const revalidate = vi.fn();
    await t.hook(t.paid(), { revalidate });
    const date = await t.repositories.holidayDates.get("h1");
    expect(date.ok && date.value?.slots[0]?.status).toBe("booked");
    expect(revalidate).toHaveBeenCalledTimes(1);
  });

  it("F-16 AC-020 confirms nothing for an amount that differs and reports it", async () => {
    const t = await approvedSetup();
    const result = await t.hook(t.paid({ amountCents: 100 }));
    expect(result).toEqual({ status: "processed", outcome: "amount_mismatch" });
    expect((await t.get()).status).toBe("awaiting_deposit");
    expect(t.sendEmail).not.toHaveBeenCalled();
    expect(await t.payments()).toHaveLength(1);
    expect((await t.payments())[0]?.status).toBe("pending");
    expect(await t.hook(t.paid({ amountCents: 100 }))).toEqual({
      status: "duplicate",
    });
  });

  it("F-16 AC-020 shows the photographer a mismatched deposit, with its amount, in the booking detail", async () => {
    const t = await approvedSetup();
    await t.hook(t.paid({ amountCents: 100 }));
    const detail = await bookingDetail(t.booking.id, {
      repositories: t.repositories,
      store: createMemoryAgreementStore(),
      now,
    } as never);
    expect(detail.ok).toBe(true);
    if (!detail.ok) return;
    expect(
      detail.value.payments.map((p) => [p.kind, p.status, p.amountCents]),
    ).toEqual([["deposit", "pending", 100]]);
  });

  it("F-16 AC-022 books the slot and sends the messages when a first delivery stopped before the slot was booked", async () => {
    const t = await approvedSetup();
    await t.repositories.holidayDates.put(holidayDate);
    await t.repositories.bookings.put({
      ...(await t.get()),
      holidaySlot: { holidayDateId: "h1", startTime: "10:00" },
    });
    const put = vi
      .spyOn(t.repositories.holidayDates, "putIfVersion")
      .mockResolvedValue({
        ok: false,
        error: { code: "unavailable", documentType: "holidayDate" },
      } as never);
    expect(await t.hook(t.paid())).toEqual({ status: "unavailable" });
    expect(t.sendEmail).not.toHaveBeenCalled();
    put.mockRestore();
    expect(await t.hook(t.paid())).toEqual({
      status: "processed",
      outcome: "confirmed",
    });
    const date = await t.repositories.holidayDates.get("h1");
    expect(date.ok && date.value?.slots[0]?.status).toBe("booked");
    expect(t.sendEmail).toHaveBeenCalledTimes(2);
    expect(await t.hook(t.paid())).toEqual({ status: "duplicate" });
    expect(t.sendEmail).toHaveBeenCalledTimes(2);
  });

  it("F-16 AC-021 sends the client and the studio message in the booking's language", async () => {
    const t = await approvedSetup("es");
    await t.hook(t.paid());
    const calls = t.sendEmail.mock.calls.map(([input]) => input);
    expect(calls).toHaveLength(2);
    const client = calls.find((c) => c.key === "booking-confirmed");
    const studio = calls.find((c) => c.key === "booking-confirmed-studio");
    expect(client).toMatchObject({
      language: "es",
      to: "ann@x.com",
      data: { clientName: "Ann Lee", petName: "Rex", location: "Elm Park" },
    });
    expect(client?.data["sessionDate"]).toMatch(/diciembre/);
    expect(studio?.language).toBe("en");
    expect(studio?.to).toBeUndefined();
  });

  it("F-16 AC-021 keeps the confirmation when a send fails or throws", async () => {
    const t = await approvedSetup();
    t.sendEmail.mockResolvedValueOnce({ ok: false, reason: "rejected" });
    t.sendEmail.mockRejectedValueOnce(new Error("boom"));
    expect((await t.hook(t.paid())).status).toBe("processed");
    expect((await t.get()).status).toBe("confirmed");
  });

  it("F-16 AC-022 changes nothing when the same event comes again", async () => {
    const t = await approvedSetup();
    await t.hook(t.paid());
    const before = await t.get();
    t.sendEmail.mockClear();
    expect(await t.hook(t.paid())).toEqual({ status: "duplicate" });
    expect(await t.get()).toEqual(before);
    expect(await t.payments()).toHaveLength(1);
    expect(t.sendEmail).not.toHaveBeenCalled();
  });

  it("F-16 AC-022 finishes the confirmation when a first delivery stopped after the payment was stored", async () => {
    const t = await approvedSetup();
    const put = vi
      .spyOn(t.repositories.bookings, "putIfStatus")
      .mockResolvedValueOnce({
        ok: false,
        error: { code: "unavailable", documentType: "booking" },
      });
    expect(await t.hook(t.paid())).toEqual({ status: "unavailable" });
    expect((await t.get()).status).toBe("awaiting_deposit");
    put.mockRestore();
    expect(await t.hook(t.paid())).toEqual({
      status: "processed",
      outcome: "confirmed",
    });
    expect((await t.get()).status).toBe("confirmed");
    expect(await t.payments()).toHaveLength(1);
  });

  it("F-16 AC-022 changes nothing for a new event after the booking moved on", async () => {
    const t = await approvedSetup();
    await t.hook(t.paid());
    const before = await t.get();
    expect(
      await t.hook(t.paid({ eventId: "evt_2", sessionId: "cs_2" })),
    ).toEqual({ status: "ignored" });
    expect(await t.get()).toEqual(before);
    expect(await t.payments()).toHaveLength(1);
  });

  it.each([
    "expired",
    "declined",
    "cancelled_by_client",
    "cancelled_by_studio",
  ])(
    "F-16 AC-023 refunds in full a deposit paid for a %s booking",
    async (status) => {
      const t = await approvedSetup();
      await t.setStatus(status);
      const before = await t.get();
      expect(await t.hook(t.paid())).toEqual({
        status: "processed",
        outcome: "refund_requested",
      });
      expect(await t.get()).toEqual(before);
      const payments = await t.payments();
      expect(payments.map((p) => [p.kind, p.status])).toEqual(
        expect.arrayContaining([
          ["deposit", "succeeded"],
          ["refund", "pending"],
        ]),
      );
      expect(t.gateway.refunds).toHaveLength(1);
      expect(t.gateway.refunds[0]?.request).toMatchObject({
        paymentIntentId: "pi_1",
        amountCents: t.booking.terms.depositCents,
      });
      expect(payments.find((p) => p.kind === "refund")?.stripeRefundId).toBe(
        "re_fake_1",
      );
      expect(t.sendEmail).not.toHaveBeenCalled();
    },
  );

  it("F-16 AC-023 refunds once when the event is delivered again", async () => {
    const t = await approvedSetup();
    await t.setStatus("expired");
    await t.hook(t.paid());
    expect(await t.hook(t.paid())).toEqual({ status: "duplicate" });
    expect(t.gateway.refunds).toHaveLength(1);
    expect(await t.payments()).toHaveLength(2);
  });

  it("F-16 AC-023 asks Stripe again after a failed refund call", async () => {
    const t = await approvedSetup();
    await t.setStatus("declined");
    t.gateway.failWith("unreachable");
    expect(await t.hook(t.paid())).toEqual({ status: "unavailable" });
    expect((await t.payments()).map((p) => p.kind)).toEqual(["deposit"]);
    t.gateway.failWith(undefined);
    expect(await t.hook(t.paid())).toEqual({
      status: "processed",
      outcome: "refund_requested",
    });
    expect((await t.payments()).map((p) => p.kind).sort()).toEqual([
      "deposit",
      "refund",
    ]);
  });

  it("F-16 AC-023 records a failed refund for a payment without an intent", async () => {
    const t = await approvedSetup();
    await t.setStatus("expired");
    const event = { ...t.paid(), paymentIntentId: undefined };
    expect(await t.hook(event as GatewayEvent)).toEqual({
      status: "processed",
      outcome: "refund_failed",
    });
    expect(t.gateway.refunds).toHaveLength(0);
    expect((await t.payments()).find((p) => p.kind === "refund")?.status).toBe(
      "failed",
    );
  });

  it.each([
    ["an event of another type", { kind: "ignored", eventId: "e" }],
    [
      "a refund event (T013)",
      {
        kind: "refund_updated",
        eventId: "e",
        refundId: "re",
        amountCents: 1,
        status: "succeeded",
      },
    ],
    ["an unpaid session", { paid: false }],
    ["a session without a booking", { bookingId: undefined }],
    ["a booking that does not exist", { bookingId: "nope" }],
    ["another currency", { currency: "eur" }],
  ])("F-16 AC-024 acknowledges and ignores %s", async (_name, change) => {
    const t = await approvedSetup();
    const event = "kind" in change ? (change as GatewayEvent) : t.paid(change);
    expect(await t.hook(event)).toEqual({ status: "ignored" });
    expect((await t.get()).status).toBe("awaiting_deposit");
    expect(await t.payments()).toHaveLength(0);
  });

  it("F-16 AC-020 refuses a wrong signature, answers not configured without a secret", async () => {
    const t = await approvedSetup();
    const body = JSON.stringify(t.paid());
    const context = {
      repositories: t.repositories,
      gateway: t.gateway,
      email: t.context.email,
      now,
      newId: () => "x",
    };
    expect(await handleStripeEvent(body, "bad", context)).toEqual({
      status: "invalid_signature",
    });
    expect(await handleStripeEvent(body, null, context)).toEqual({
      status: "invalid_signature",
    });
    expect(
      await handleStripeEvent(body, "x", {
        ...context,
        gateway: createUnconfiguredGateway(),
      }),
    ).toEqual({ status: "not_configured" });
    expect((await t.get()).status).toBe("awaiting_deposit");
  });

  it("F-16 AC-022 answers unavailable, never throws, when storage fails", async () => {
    const t = await approvedSetup();
    vi.spyOn(t.repositories.bookings, "get").mockRejectedValue(new Error("x"));
    expect(await t.hook(t.paid())).toEqual({ status: "unavailable" });
    vi.restoreAllMocks();
    vi.spyOn(t.repositories.bookings, "get").mockResolvedValue({
      ok: false,
      error: { code: "unavailable" },
    } as never);
    expect(await t.hook(t.paid())).toEqual({ status: "unavailable" });
  });
});
