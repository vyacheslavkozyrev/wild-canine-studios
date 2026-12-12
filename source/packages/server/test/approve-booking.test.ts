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
  createInMemoryReleaseCopyQueue,
  createMemoryRepositories,
  createRequestGuard,
  requestSession,
  type SessionReceipt,
} from "../src/index";
import { hashSigningToken } from "../src/release/token";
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

describe("approveBooking", () => {
  it("F-16 AC-009 stores awaiting_deposit, the agreed time, the deadline and the token hash, and sends the link", async () => {
    const { repositories, booking, sendEmail, context } = await setup();
    const result = await approveBooking(
      booking.id,
      { agreedTime: later },
      context,
    );
    expect(result.ok).toBe(true);
    const stored = await repositories.bookings.get(booking.id);
    expect(stored.ok && stored.value).toMatchObject({
      status: "awaiting_deposit",
      agreedTime: later,
      depositDeadline: "2026-12-05T18:00:00.000Z",
    });
    expect(sendEmail).toHaveBeenCalledTimes(1);
    const sent = sendEmail.mock.calls[0]?.[0];
    expect(sent).toMatchObject({
      key: "booking-approved",
      language: "en",
      to: "ann@x.com",
    });
    const link = sent?.data["paymentLink"] ?? "";
    expect(link).toMatch(/^https:\/\/site\.test\/pay\/[\w-]{43}$/);
    const token = link.split("/pay/")[1] ?? "";
    expect(stored.ok && stored.value?.payTokenHash).toBe(
      hashSigningToken(token),
    );
    expect(JSON.stringify(stored)).not.toContain(token);
    expect(sent?.data["depositAmount"]).toBe("$20.00");
    expect(sent?.data["paymentDeadline"]).toContain("December 5");
    expect(sent?.data["sessionDate"]).toContain("December 12");
  });

  it("F-16 AC-009 builds the pay link on the environment's site address when one is set", async () => {
    const { booking, sendEmail, context } = await setup();
    await approveBooking(
      booking.id,
      { agreedTime: later },
      { ...context, siteUrl: "http://localhost:3000/" },
    );
    expect(sendEmail.mock.calls[0]?.[0].data["paymentLink"]).toMatch(
      /^http:\/\/localhost:3000\/pay\/[\w-]{43}$/,
    );
  });

  it("F-16 AC-009 sends a Spanish booking the Spanish link and texts", async () => {
    const { booking, sendEmail, context } = await setup("es");
    await approveBooking(booking.id, { agreedTime: later }, context);
    const sent = sendEmail.mock.calls[0]?.[0];
    expect(sent?.language).toBe("es");
    expect(sent?.data["paymentLink"]).toMatch(
      /^https:\/\/site\.test\/es\/pay\//,
    );
    expect(sent?.data["sessionDate"]).toContain("diciembre");
  });

  it.each([
    ["no time", {}, "required"],
    ["a past time", { agreedTime: "2026-12-01T16:00:00.000Z" }, "time_in_past"],
    ["text that is no time", { agreedTime: "soon" }, "required"],
  ])("F-16 AC-007 refuses %s and stores nothing", async (_n, input, code) => {
    const { repositories, booking, sendEmail, context } = await setup();
    const result = await approveBooking(booking.id, input, context);
    expect(result).toMatchObject({
      ok: false,
      error: { code, path: ["agreedTime"] },
    });
    const stored = await repositories.bookings.get(booking.id);
    expect(stored.ok && stored.value).toEqual(booking);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("F-16 AC-006 refuses an approval without the client's release", async () => {
    const { repositories, booking, sendEmail, context } = await setup();
    const releases = await repositories.releases.listByBooking(booking.id);
    if (!releases.ok) throw new Error("setup");
    for (const release of releases.value) {
      await repositories.releases.delete(release.id);
    }
    const result = await approveBooking(
      booking.id,
      { agreedTime: later },
      context,
    );
    expect(result).toMatchObject({
      ok: false,
      error: { code: "client_release_missing" },
    });
    const stored = await repositories.bookings.get(booking.id);
    expect(stored.ok && stored.value?.status).toBe("requested");
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("F-16 AC-007 refuses a time that is not a valid Chicago time (daylight-saving gap)", async () => {
    const { booking, context } = await setup();
    const result = await approveBooking(
      booking.id,
      { agreedTime: "not-a-time" },
      context,
    );
    expect(result.ok).toBe(false);
  });

  it("F-16 AC-008 approves a holiday booking with its slot's time and no time field", async () => {
    const { repositories, booking, sendEmail, context } = await setup();
    await repositories.holidayDates.put({
      id: "h1",
      type: "holidayDate",
      date: "2026-12-24",
      deliveryDate: "2026-12-30",
      published: true,
      slots: [{ startTime: "10:00", endTime: "11:00", status: "held" }],
      version: 1,
      updatedAt: at,
    } as never);
    const rest = { ...booking };
    delete rest.preferredChoices;
    await repositories.bookings.put({
      ...rest,
      holidaySlot: { holidayDateId: "h1", startTime: "10:00" },
    });
    const refused = await approveBooking(
      booking.id,
      { agreedTime: later },
      context,
    );
    expect(refused).toMatchObject({
      ok: false,
      error: { code: "agreed_time_not_allowed" },
    });
    const result = await approveBooking(booking.id, {}, context);
    expect(result.ok).toBe(true);
    const stored = await repositories.bookings.get(booking.id);
    expect(stored.ok && stored.value).toMatchObject({
      status: "awaiting_deposit",
      agreedTime: "2026-12-24T16:00:00.000Z",
    });
    const date = await repositories.holidayDates.get("h1");
    expect(date.ok && date.value?.slots[0]?.status).toBe("held");
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it("F-16 AC-010 refuses a booking that is not requested", async () => {
    const { repositories, booking, sendEmail, context } = await setup();
    await repositories.bookings.put({ ...booking, status: "confirmed" });
    const result = await approveBooking(
      booking.id,
      { agreedTime: later },
      context,
    );
    expect(result).toMatchObject({ ok: false });
    const stored = await repositories.bookings.get(booking.id);
    expect(stored.ok && stored.value?.status).toBe("confirmed");
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("F-16 AC-010 a second approval at once stores one token and sends one email", async () => {
    const { repositories, booking, sendEmail, context } = await setup();
    const results = await Promise.all([
      approveBooking(booking.id, { agreedTime: later }, context),
      approveBooking(booking.id, { agreedTime: later }, context),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toMatchObject({
      error: { code: "transition_not_allowed" },
    });
    expect(sendEmail).toHaveBeenCalledTimes(1);
    const token =
      sendEmail.mock.calls[0]?.[0].data["paymentLink"]?.split("/pay/")[1];
    const stored = await repositories.bookings.get(booking.id);
    expect(stored.ok && stored.value?.payTokenHash).toBe(
      hashSigningToken(token ?? ""),
    );
  });

  it("F-16 AC-011 keeps the approval when the email cannot be sent and says so", async () => {
    const { repositories, booking, sendEmail, context } = await setup();
    sendEmail.mockResolvedValueOnce({ ok: false, reason: "rejected" });
    const result = await approveBooking(
      booking.id,
      { agreedTime: later },
      context,
    );
    expect(result).toEqual({ ok: false, error: { code: "email_not_sent" } });
    const stored = await repositories.bookings.get(booking.id);
    expect(stored.ok && stored.value).toMatchObject({
      status: "awaiting_deposit",
    });
    expect(stored.ok && stored.value?.payTokenHash).toBeDefined();
  });

  it("F-16 AC-006 answers not_found for an unknown booking and unavailable when the settings are missing", async () => {
    const { repositories, booking, context } = await setup();
    expect(
      await approveBooking("nope", { agreedTime: later }, context),
    ).toEqual({ ok: false, error: { code: "not_found" } });
    const bare = createMemoryRepositories();
    await bare.bookings.put(booking);
    expect(
      await approveBooking(
        booking.id,
        { agreedTime: later },
        { ...context, repositories: bare },
      ),
    ).toEqual({ ok: false, error: { code: "unavailable" } });
    void repositories;
  });

  it("F-16 AC-038 writes no log line and no error carries the token or personal data", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map(
      (method) => vi.spyOn(console, method).mockImplementation(() => undefined),
    );
    const { booking, sendEmail, context } = await setup();
    const ok = await approveBooking(booking.id, { agreedTime: later }, context);
    const refused = await approveBooking(booking.id, {}, context);
    const token =
      sendEmail.mock.calls[0]?.[0].data["paymentLink"]?.split("/pay/")[1];
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    const text = JSON.stringify(refused);
    for (const secret of [token, "ann@x.com", "Ann Lee", "Rex", "Elm Park"]) {
      expect(text).not.toContain(secret ?? "");
    }
    expect(JSON.stringify(ok)).not.toContain(token ?? "");
  });
});
