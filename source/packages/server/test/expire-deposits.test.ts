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
  expireOverdueDeposits,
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
const overdueAt = "2026-12-03T17:00:00.000Z";
const futureAt = "2026-12-04T18:00:00.000Z";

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

type Repos = Awaited<ReturnType<typeof setup>>["repositories"];

/** An awaiting-deposit booking with the given deadline, optionally holding the holiday slot. */
async function awaiting(
  s: Awaited<ReturnType<typeof setup>>,
  id: string,
  deadline: string,
  holiday = false,
) {
  const rest = { ...s.booking, id };
  if (holiday) {
    delete rest.preferredChoices;
    await s.repositories.holidayDates.put(holidayDate);
  }
  const booking = {
    ...rest,
    status: "awaiting_deposit" as const,
    agreedTime: "2026-12-12T16:00:00.000Z",
    depositDeadline: deadline,
    payTokenHash: "hash",
    ...(holiday && {
      holidaySlot: { holidayDateId: "h1", startTime: "10:00" },
    }),
  };
  await s.repositories.bookings.put(booking);
  return booking;
}

const stored = async (repositories: Repos, id: string) => {
  const found = await repositories.bookings.get(id);
  return found.ok ? found.value : null;
};

describe("expireOverdueDeposits", () => {
  it("F-16 AC-026 declines an overdue booking, drops the token, frees the slot and sends one email", async () => {
    const s = await setup("es");
    const booking = await awaiting(s, s.booking.id, overdueAt, true);
    const log = vi.fn();
    const result = await expireOverdueDeposits({ ...s.context, log });
    expect(result).toMatchObject({
      expired: 1,
      skipped: 0,
      failed: 0,
      slotNotFreed: 0,
    });
    const doc = await stored(s.repositories, booking.id);
    expect(doc).toMatchObject({ status: "declined" });
    expect(doc && "payTokenHash" in doc).toBe(false);
    const date = await s.repositories.holidayDates.get("h1");
    expect(date.ok && date.value?.slots[0]?.status).toBe("free");
    expect(s.sendEmail).toHaveBeenCalledTimes(1);
    expect(s.sendEmail.mock.calls[0]?.[0]).toMatchObject({
      key: "booking-declined",
      language: "es",
      to: "ann@x.com",
      data: { clientName: "Ann Lee", petName: "Rex" },
    });
    expect(s.sendEmail.mock.calls[0]?.[0].data).not.toHaveProperty("message");
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/ann|Rex|Lee/);
  });

  it("F-16 AC-026 leaves a booking before its deadline and one in another state", async () => {
    const s = await setup();
    const open = await awaiting(s, "b-open", futureAt);
    await s.repositories.bookings.put({
      ...open,
      id: "b-conf",
      status: "confirmed",
      depositDeadline: overdueAt,
    });
    const result = await expireOverdueDeposits(s.context);
    expect(result).toMatchObject({ expired: 0, failed: 0 });
    expect((await stored(s.repositories, "b-open"))?.status).toBe(
      "awaiting_deposit",
    );
    expect((await stored(s.repositories, "b-conf"))?.status).toBe("confirmed");
    expect(s.sendEmail).not.toHaveBeenCalled();
  });

  it("F-16 AC-027 skips a booking whose deposit succeeded", async () => {
    const s = await setup();
    const booking = await awaiting(s, s.booking.id, overdueAt);
    await s.repositories.payments.put({
      id: "pay-1",
      type: "payment",
      bookingId: booking.id,
      kind: "deposit",
      stripeEventIds: ["evt_1"],
      amountCents: 2000,
      status: "succeeded",
      at,
      createdAt: at,
      updatedAt: at,
    });
    const result = await expireOverdueDeposits(s.context);
    expect(result).toMatchObject({ expired: 0, skipped: 1 });
    expect((await stored(s.repositories, booking.id))?.status).toBe(
      "awaiting_deposit",
    );
    expect(s.sendEmail).not.toHaveBeenCalled();
  });

  it("F-16 AC-028 two runs, also at once, expire once and send one email", async () => {
    const s = await setup();
    const booking = await awaiting(s, s.booking.id, overdueAt);
    const [a, b] = await Promise.all([
      expireOverdueDeposits(s.context),
      expireOverdueDeposits(s.context),
    ]);
    expect(a.expired + b.expired).toBe(1);
    const again = await expireOverdueDeposits(s.context);
    expect(again).toMatchObject({ expired: 0 });
    expect(s.sendEmail).toHaveBeenCalledTimes(1);
    expect((await stored(s.repositories, booking.id))?.status).toBe("declined");
  });

  it("F-16 AC-026 one failing booking does not stop the others and a failed email keeps the expiry", async () => {
    const s = await setup();
    await awaiting(s, "b-1", "2026-12-02T10:00:00.000Z");
    await awaiting(s, "b-2", "2026-12-03T10:00:00.000Z");
    const original = s.repositories.payments.listByBooking.bind(
      s.repositories.payments,
    );
    vi.spyOn(s.repositories.payments, "listByBooking").mockImplementation(
      async (id) => {
        if (id === "b-1") throw new Error("boom");
        return original(id);
      },
    );
    s.sendEmail.mockResolvedValue({ ok: false, reason: "rejected" });
    const log = vi.fn();
    const result = await expireOverdueDeposits({ ...s.context, log });
    expect(result).toMatchObject({ expired: 1, failed: 1, failedIds: ["b-1"] });
    expect((await stored(s.repositories, "b-1"))?.status).toBe(
      "awaiting_deposit",
    );
    expect((await stored(s.repositories, "b-2"))?.status).toBe("declined");
    expect(log).toHaveBeenCalledWith({ event: "failed", bookingId: "b-1" });
  });

  it("F-16 AC-026 reports a slot that could not be freed", async () => {
    const s = await setup();
    await awaiting(s, s.booking.id, overdueAt, true);
    vi.spyOn(s.repositories.holidayDates, "putIfVersion").mockResolvedValue({
      ok: false,
      error: { code: "unavailable" },
    } as never);
    const result = await expireOverdueDeposits(s.context);
    expect(result).toMatchObject({
      expired: 0,
      slotNotFreed: 1,
      slotNotFreedIds: [s.booking.id],
    });
    expect((await stored(s.repositories, s.booking.id))?.status).toBe(
      "declined",
    );
    expect(s.sendEmail).toHaveBeenCalledTimes(1);
  });

  it("F-16 AC-028 a later run frees the slot of a declined booking that is still held", async () => {
    const s = await setup();
    await awaiting(s, s.booking.id, overdueAt, true);
    const spy = vi
      .spyOn(s.repositories.holidayDates, "putIfVersion")
      .mockResolvedValue({
        ok: false,
        error: { code: "unavailable" },
      } as never);
    await expireOverdueDeposits(s.context);
    spy.mockRestore();
    const second = await expireOverdueDeposits(s.context);
    expect(second).toMatchObject({
      expired: 0,
      slotFreedLater: 1,
      slotFreedLaterIds: [s.booking.id],
    });
    const date = await s.repositories.holidayDates.get("h1");
    expect(date.ok && date.value?.slots[0]?.status).toBe("free");
    const third = await expireOverdueDeposits(s.context);
    expect(third.slotFreedLater).toBe(0);
    expect(s.sendEmail).toHaveBeenCalledTimes(1);
  });

  it("F-16 AC-028 a slot now held by another booking is left alone", async () => {
    const s = await setup();
    await awaiting(s, s.booking.id, overdueAt, true);
    const spy = vi
      .spyOn(s.repositories.holidayDates, "putIfVersion")
      .mockResolvedValue({
        ok: false,
        error: { code: "unavailable" },
      } as never);
    await expireOverdueDeposits(s.context);
    spy.mockRestore();
    await s.repositories.bookings.put({
      ...s.booking,
      id: "b-other",
      status: "requested",
      holidaySlot: { holidayDateId: "h1", startTime: "10:00" },
    } as never);
    const second = await expireOverdueDeposits(s.context);
    expect(second.slotFreedLater).toBe(0);
    const date = await s.repositories.holidayDates.get("h1");
    expect(date.ok && date.value?.slots[0]?.status).toBe("held");
  });

  it("F-16 AC-026 an unreadable list returns zero counts", async () => {
    const s = await setup();
    vi.spyOn(s.repositories.bookings, "list").mockRejectedValue(new Error("x"));
    const result = await expireOverdueDeposits(s.context);
    expect(result).toMatchObject({ expired: 0, failed: 0, listed: false });
  });
});
