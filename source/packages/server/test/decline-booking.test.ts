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
  declineBooking,
  resendPayLink,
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

async function withHoliday() {
  const s = await setup();
  await s.repositories.holidayDates.put(holidayDate);
  const rest = { ...s.booking };
  delete rest.preferredChoices;
  const booking = {
    ...rest,
    holidaySlot: { holidayDateId: "h1", startTime: "10:00" },
  };
  await s.repositories.bookings.put(booking);
  return { ...s, booking };
}

describe("declineBooking", () => {
  it("F-16 AC-015 declines a requested booking and sends the message in its language", async () => {
    const { repositories, booking, sendEmail, context } = await setup("es");
    const result = await declineBooking(
      booking.id,
      { note: "  Sin fechas.  " },
      context,
    );
    expect(result.ok).toBe(true);
    const stored = await repositories.bookings.get(booking.id);
    expect(stored.ok && stored.value).toMatchObject({
      status: "declined",
      declineNote: "Sin fechas.",
    });
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0]?.[0]).toMatchObject({
      key: "booking-declined",
      language: "es",
      to: "ann@x.com",
      data: { message: "Sin fechas." },
    });
  });

  it("F-16 AC-015 declines without a message and refuses one over 1000 characters", async () => {
    const { repositories, booking, sendEmail, context } = await setup();
    const long = await declineBooking(
      booking.id,
      { note: "x".repeat(1001) },
      context,
    );
    expect(long).toMatchObject({ ok: false, error: { code: "too_long" } });
    expect(sendEmail).not.toHaveBeenCalled();
    const result = await declineBooking(booking.id, {}, context);
    expect(result.ok).toBe(true);
    expect(sendEmail.mock.calls[0]?.[0].data).not.toHaveProperty("message");
    const stored = await repositories.bookings.get(booking.id);
    expect(stored.ok && stored.value).not.toHaveProperty("declineNote");
  });

  it("F-16 AC-015 declines a booking awaiting its deposit", async () => {
    const { repositories, booking, context } = await setup();
    await approveBooking(booking.id, { agreedTime: later }, context);
    const result = await declineBooking(booking.id, {}, context);
    expect(result.ok).toBe(true);
    const stored = await repositories.bookings.get(booking.id);
    expect(stored.ok && stored.value?.status).toBe("declined");
  });

  it("F-16 AC-016 frees a held holiday slot", async () => {
    const { repositories, booking, context } = await withHoliday();
    const revalidate = vi.fn();
    const result = await declineBooking(
      booking.id,
      {},
      {
        ...context,
        revalidate,
      },
    );
    expect(result.ok).toBe(true);
    const date = await repositories.holidayDates.get("h1");
    expect(date.ok && date.value?.slots[0]?.status).toBe("free");
    expect(revalidate).toHaveBeenCalledTimes(1);
  });

  it("F-16 AC-016 touches no holiday data for a booking without a slot", async () => {
    const { repositories, booking, context } = await setup();
    const get = vi.spyOn(repositories.holidayDates, "get");
    const put = vi.spyOn(repositories.holidayDates, "putIfVersion");
    await declineBooking(booking.id, {}, context);
    expect(get).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
  });

  it.each(["confirmed", "declined", "gallery_open"] as const)(
    "F-16 AC-017 refuses a %s booking and changes nothing",
    async (status) => {
      const { repositories, booking, sendEmail, context } = await setup();
      await repositories.bookings.put({ ...booking, status });
      const result = await declineBooking(booking.id, {}, context);
      expect(result).toMatchObject({ ok: false });
      const stored = await repositories.bookings.get(booking.id);
      expect(stored.ok && stored.value).toEqual({ ...booking, status });
      expect(sendEmail).not.toHaveBeenCalled();
    },
  );

  it("F-16 AC-017 kills the pay token of a booking awaiting its deposit", async () => {
    const { repositories, booking, context } = await setup();
    await approveBooking(booking.id, { agreedTime: later }, context);
    await declineBooking(booking.id, {}, context);
    const stored = await repositories.bookings.get(booking.id);
    expect(stored.ok && stored.value).not.toHaveProperty("payTokenHash");
  });

  it("F-16 AC-017 answers not_found and a second decline at once is stored and sent once", async () => {
    const { booking, sendEmail, context } = await setup();
    expect(await declineBooking("nope", {}, context)).toEqual({
      ok: false,
      error: { code: "not_found" },
    });
    const results = await Promise.all([
      declineBooking(booking.id, {}, context),
      declineBooking(booking.id, {}, context),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it("F-16 AC-018 keeps the decline when the email cannot be sent and says so", async () => {
    const { repositories, booking, sendEmail, context } = await withHoliday();
    sendEmail.mockResolvedValueOnce({ ok: false, reason: "rejected" });
    const result = await declineBooking(booking.id, {}, context);
    expect(result).toEqual({ ok: false, error: { code: "email_not_sent" } });
    const stored = await repositories.bookings.get(booking.id);
    expect(stored.ok && stored.value?.status).toBe("declined");
    const date = await repositories.holidayDates.get("h1");
    expect(date.ok && date.value?.slots[0]?.status).toBe("free");
  });

  it.each([true, false])(
    "F-16 AC-016 keeps the decline and says the slot is still held when it cannot be freed (email sent: %s)",
    async (emailOk) => {
      const { repositories, booking, sendEmail, context } = await withHoliday();
      vi.spyOn(repositories.holidayDates, "putIfVersion").mockResolvedValue({
        ok: false,
        error: { code: "unavailable" },
      } as never);
      if (!emailOk) {
        sendEmail.mockResolvedValueOnce({ ok: false, reason: "rejected" });
      }
      const result = await declineBooking(booking.id, {}, context);
      expect(result).toEqual({
        ok: false,
        error: { code: "slot_not_freed", emailSent: emailOk },
      });
      const stored = await repositories.bookings.get(booking.id);
      expect(stored.ok && stored.value?.status).toBe("declined");
      const date = await repositories.holidayDates.get("h1");
      expect(date.ok && date.value?.slots[0]?.status).toBe("held");
    },
  );

  it("F-16 AC-038 writes no log line and no error carries personal data", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map(
      (method) => vi.spyOn(console, method).mockImplementation(() => undefined),
    );
    const { booking, context } = await setup();
    await declineBooking(booking.id, {}, context);
    const refused = await declineBooking(booking.id, {}, context);
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    const text = JSON.stringify(refused);
    for (const secret of ["ann@x.com", "Ann Lee", "Rex", "Elm Park"]) {
      expect(text).not.toContain(secret);
    }
  });
});

describe("resendPayLink", () => {
  const approved = async () => {
    const s = await setup();
    await approveBooking(s.booking.id, { agreedTime: later }, s.context);
    const first =
      s.sendEmail.mock.calls[0]?.[0].data["paymentLink"]?.split("/pay/")[1] ??
      "";
    s.sendEmail.mockClear();
    return { ...s, first };
  };

  it("F-16 AC-014 replaces the token and sends the approval email again", async () => {
    const { repositories, booking, sendEmail, context, first } =
      await approved();
    const result = await resendPayLink(booking.id, context);
    expect(result.ok).toBe(true);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0]?.[0]).toMatchObject({
      key: "booking-approved",
      to: "ann@x.com",
    });
    const second =
      sendEmail.mock.calls[0]?.[0].data["paymentLink"]?.split("/pay/")[1] ?? "";
    expect(second).not.toBe(first);
    const stored = await repositories.bookings.get(booking.id);
    expect(stored.ok && stored.value?.payTokenHash).toBe(
      hashSigningToken(second),
    );
    expect(stored.ok && stored.value?.payTokenHash).not.toBe(
      hashSigningToken(first),
    );
    expect(stored.ok && stored.value?.depositDeadline).toBe(
      "2026-12-05T18:00:00.000Z",
    );
  });

  it("F-16 AC-014 is refused after the deadline", async () => {
    const { repositories, booking, sendEmail, context } = await approved();
    const before = await repositories.bookings.get(booking.id);
    const result = await resendPayLink(booking.id, {
      ...context,
      now: new Date("2026-12-05T18:00:00Z"),
    });
    expect(result).toMatchObject({
      ok: false,
      error: { code: "transition_not_allowed" },
    });
    expect(await repositories.bookings.get(booking.id)).toEqual(before);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it.each(["requested", "confirmed", "declined"] as const)(
    "F-16 AC-014 is refused for a %s booking",
    async (status) => {
      const { repositories, booking, sendEmail, context } = await approved();
      await repositories.bookings.put({ ...booking, status });
      const result = await resendPayLink(booking.id, context);
      expect(result).toMatchObject({
        ok: false,
        error: { code: "transition_not_allowed" },
      });
      expect(sendEmail).not.toHaveBeenCalled();
    },
  );

  it("F-16 AC-014 answers not_found and says so when the email is not sent, keeping the new token", async () => {
    const { repositories, booking, sendEmail, context } = await approved();
    expect(await resendPayLink("nope", context)).toEqual({
      ok: false,
      error: { code: "not_found" },
    });
    sendEmail.mockResolvedValueOnce({ ok: false, reason: "rejected" });
    const result = await resendPayLink(booking.id, context);
    expect(result).toEqual({ ok: false, error: { code: "email_not_sent" } });
    const stored = await repositories.bookings.get(booking.id);
    expect(stored.ok && stored.value?.status).toBe("awaiting_deposit");
  });
});
