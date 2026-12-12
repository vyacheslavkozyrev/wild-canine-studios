import { describe, expect, it, vi } from "vitest";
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
  readPayPage,
  startDepositPayment,
  createFakePaymentGateway,
  createUnconfiguredGateway,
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

async function approvedSetup(language: "en" | "es" = "en") {
  const s = await setup(language);
  const result = await approveBooking(
    s.booking.id,
    { agreedTime: later },
    s.context,
  );
  expect(result.ok).toBe(true);
  const link = s.sendEmail.mock.calls[0]?.[0].data["paymentLink"] ?? "";
  const token = link.split("/pay/")[1] ?? "";
  const pay = { repositories: s.repositories, now };
  return { ...s, token, pay };
}

describe("pay page", () => {
  it("F-16 AC-013 shows an open page with the first name and the service only", async () => {
    const { token, pay } = await approvedSetup();
    const read = await readPayPage(token, pay);
    expect(read).toEqual({
      ok: true,
      value: {
        state: "open",
        language: "en",
        firstName: "Ann",
        serviceName: expect.any(String),
      },
    });
    expect(JSON.stringify(read)).not.toMatch(/ann@x|Lee|Elm Park|Rex|555/);
  });

  it.each(["", "short", "not a token!!", "x".repeat(200)])(
    "F-16 AC-013 shows not found for the malformed token %j without a lookup",
    async (token) => {
      const { repositories } = await setup();
      const lookup = vi.spyOn(repositories.bookings, "getByPayTokenHash");
      expect(await readPayPage(token, { repositories, now })).toEqual({
        ok: true,
        value: { state: "not_found" },
      });
      expect(lookup).not.toHaveBeenCalled();
    },
  );

  it("F-16 AC-013 shows not found for an unknown token", async () => {
    const { pay } = await approvedSetup();
    const read = await readPayPage("A".repeat(43), pay);
    expect(read).toEqual({ ok: true, value: { state: "not_found" } });
  });

  it("F-16 AC-013 shows expired after the deadline, in the booking's language", async () => {
    const { token, repositories } = await approvedSetup("es");
    const read = await readPayPage(token, {
      repositories,
      now: new Date("2026-12-05T18:00:00Z"),
    });
    expect(read).toMatchObject({
      ok: true,
      value: { state: "expired", language: "es", firstName: "Ann" },
    });
  });

  it("F-16 AC-013 shows paid for a confirmed booking", async () => {
    const { token, repositories, booking } = await approvedSetup();
    const stored = await repositories.bookings.get(booking.id);
    if (!stored.ok || stored.value === null) throw new Error("setup");
    await repositories.bookings.put({ ...stored.value, status: "confirmed" });
    const read = await readPayPage(token, { repositories, now });
    expect(read).toMatchObject({ ok: true, value: { state: "paid" } });
  });

  it("F-16 AC-013 shows not found for a declined booking", async () => {
    const { token, repositories, booking } = await approvedSetup();
    const stored = await repositories.bookings.get(booking.id);
    if (!stored.ok || stored.value === null) throw new Error("setup");
    await repositories.bookings.put({ ...stored.value, status: "declined" });
    expect(await readPayPage(token, { repositories, now })).toEqual({
      ok: true,
      value: { state: "not_found" },
    });
  });

  it("F-16 AC-013 answers unavailable when the repository fails", async () => {
    const { token, repositories } = await approvedSetup();
    vi.spyOn(repositories.bookings, "getByPayTokenHash").mockResolvedValue({
      ok: false,
      error: { code: "unavailable", documentType: "booking" },
    });
    expect(await readPayPage(token, { repositories, now })).toEqual({
      ok: false,
      error: { code: "unavailable" },
    });
  });
});

describe("start the deposit payment", () => {
  it("F-16 AC-012 creates a Checkout Session for the deposit of the terms and returns its URL", async () => {
    const { token, pay, booking } = await approvedSetup();
    const gateway = createFakePaymentGateway();
    const result = await startDepositPayment(token, { ...pay, gateway });
    expect(result).toEqual({
      ok: true,
      value: { redirectUrl: "https://checkout.fake.test/cs_fake_1" },
    });
    expect(gateway.checkouts).toEqual([
      {
        bookingId: booking.id,
        amountCents: booking.terms.depositCents,
        customerEmail: "ann@x.com",
        returnPath: `/pay/${token}`,
      },
    ]);
  });

  it("F-16 AC-012 adds the Spanish prefix to the return path of a Spanish booking", async () => {
    const { token, pay } = await approvedSetup("es");
    const gateway = createFakePaymentGateway();
    await startDepositPayment(token, { ...pay, gateway });
    expect(gateway.checkouts[0]?.returnPath).toBe(`/es/pay/${token}`);
  });

  it("F-16 AC-012 creates a fresh session at every opening and changes no state", async () => {
    const { token, pay, repositories, booking } = await approvedSetup();
    const gateway = createFakePaymentGateway();
    const before = await repositories.bookings.get(booking.id);
    await startDepositPayment(token, { ...pay, gateway });
    await startDepositPayment(token, { ...pay, gateway });
    expect(gateway.checkouts).toHaveLength(2);
    expect(await repositories.bookings.get(booking.id)).toEqual(before);
  });

  it.each([
    ["unknown", "A".repeat(43), "2026-12-04T18:00:00Z", "not_found"],
    ["past the deadline", "", "2026-12-05T18:00:00Z", "expired"],
  ])(
    "F-16 AC-013 creates no session for a token that is %s",
    async (_name, other, at2, state) => {
      const { token, repositories } = await approvedSetup();
      const gateway = createFakePaymentGateway();
      const result = await startDepositPayment(other || token, {
        repositories,
        gateway,
        now: new Date(at2),
      });
      expect(result).toMatchObject({
        ok: false,
        error: { code: "not_open", view: { state } },
      });
      expect(gateway.checkouts).toHaveLength(0);
    },
  );

  it("F-16 AC-013 creates no session for an already paid booking", async () => {
    const { token, pay, repositories, booking } = await approvedSetup();
    const stored = await repositories.bookings.get(booking.id);
    if (!stored.ok || stored.value === null) throw new Error("setup");
    await repositories.bookings.put({ ...stored.value, status: "confirmed" });
    const gateway = createFakePaymentGateway();
    const result = await startDepositPayment(token, { ...pay, gateway });
    expect(result).toMatchObject({
      ok: false,
      error: { code: "not_open", view: { state: "paid" } },
    });
    expect(gateway.checkouts).toHaveLength(0);
  });

  it("F-16 AC-012 creates no second session when the deposit is already recorded as paid", async () => {
    const { token, pay, repositories, booking } = await approvedSetup();
    await repositories.payments.put({
      id: "pay-1",
      type: "payment",
      bookingId: booking.id,
      kind: "deposit",
      stripeEventIds: ["evt_1"],
      amountCents: booking.terms.depositCents,
      status: "succeeded",
      at: at,
      createdAt: at,
      updatedAt: at,
    } as never);
    const gateway = createFakePaymentGateway();
    const result = await startDepositPayment(token, { ...pay, gateway });
    expect(result).toMatchObject({
      ok: false,
      error: { code: "not_open", view: { state: "paid" } },
    });
    expect(gateway.checkouts).toHaveLength(0);
    expect(await readPayPage(token, pay)).toMatchObject({
      ok: true,
      value: { state: "paid" },
    });
  });

  it("F-16 AC-039 says payments are not set up without Stripe and changes nothing", async () => {
    const { token, pay, repositories, booking } = await approvedSetup();
    const before = await repositories.bookings.get(booking.id);
    const result = await startDepositPayment(token, {
      ...pay,
      gateway: createUnconfiguredGateway(),
    });
    expect(result).toEqual({ ok: false, error: { code: "not_configured" } });
    expect(await repositories.bookings.get(booking.id)).toEqual(before);
  });

  it.each([
    ["not_configured", "not_configured"],
    ["rejected", "unavailable"],
    ["unreachable", "unavailable"],
  ] as const)(
    "F-16 AC-012 maps a gateway error %s to %s",
    async (failure, code) => {
      const { token, pay } = await approvedSetup();
      const gateway = createFakePaymentGateway();
      gateway.failWith(failure);
      expect(await startDepositPayment(token, { ...pay, gateway })).toEqual({
        ok: false,
        error: { code },
      });
    },
  );

  it("F-16 AC-012 answers unavailable when the repository throws", async () => {
    const { token, pay, repositories } = await approvedSetup();
    vi.spyOn(repositories.bookings, "getByPayTokenHash").mockRejectedValue(
      new Error("boom"),
    );
    const result = await startDepositPayment(token, {
      ...pay,
      gateway: createFakePaymentGateway(),
    });
    expect(result).toEqual({ ok: false, error: { code: "unavailable" } });
  });

  it("F-16 AC-038 writes no log line and returns no token, id or address in an error", async () => {
    const { token, pay } = await approvedSetup();
    const spies = (["log", "info", "warn", "error", "debug"] as const).map(
      (m) => vi.spyOn(console, m).mockImplementation(() => undefined),
    );
    const gateway = createFakePaymentGateway();
    gateway.failWith("rejected");
    const failed = await startDepositPayment(token, { ...pay, gateway });
    await readPayPage(token, pay);
    expect(JSON.stringify(failed)).not.toMatch(/ann@x|cs_|booking|id-/);
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });
});
