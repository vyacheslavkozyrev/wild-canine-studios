import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_PRICING_SETTINGS,
  LAUNCH_SERVICES,
  PRICING_SETTINGS_ID,
  type HolidayDateDocument,
  type Service,
} from "@wcs/core";
import {
  createMemoryRepositories,
  createInMemoryReleaseCopyQueue,
  createRequestGuard,
  requestSession,
  type SessionReceipt,
} from "../src/index";
import { publishReleaseTexts } from "./release-setup";

const [holiday, , standard] = LAUNCH_SERVICES as [Service, Service, Service];
const now = new Date("2026-12-03T18:00:00Z");
const at = now.toISOString();

const dateDocument = (
  extra: Partial<HolidayDateDocument> = {},
): HolidayDateDocument => ({
  id: "h1",
  type: "holidayDate",
  date: "2026-12-20",
  deliveryDate: "2026-12-23",
  published: true,
  version: 0,
  updatedAt: at,
  slots: [
    { startTime: "10:00", endTime: "10:30", status: "free" },
    { startTime: "11:00", endTime: "11:30", status: "held" },
    { startTime: "12:00", endTime: "12:30", status: "booked" },
    { startTime: "13:00", endTime: "13:30", status: "closed" },
  ],
  ...extra,
});

async function setup(date: HolidayDateDocument = dateDocument()) {
  const repositories = createMemoryRepositories();
  for (const service of [standard, holiday]) {
    await repositories.services.put({
      ...service,
      type: "service",
      updatedAt: at,
    });
  }
  await repositories.pricingSettings.put({
    ...DEFAULT_PRICING_SETTINGS,
    id: PRICING_SETTINGS_ID,
    type: "pricingSettings",
    updatedAt: at,
  });
  await repositories.holidayDates.put(date);
  await publishReleaseTexts(repositories);
  const queue = createInMemoryReleaseCopyQueue();
  const revalidate = vi.fn();
  let n = 0;
  const context = (guard = createRequestGuard<SessionReceipt>(() => now)) => ({
    repositories,
    guard,
    queue,
    address: "203.0.113.9",
    now,
    revalidate,
    newId: () => `id-${++n}`,
  });
  return { repositories, revalidate, context };
}

const slotRequest = (
  startTime = "10:00",
  email = "ann@x.com",
  extra: object = {},
) => ({
  serviceId: holiday.id,
  client: { name: "Ann Lee", email, phone: "+1 847 555 0100" },
  location: "Elm Park",
  pets: [{ name: "Rex", breed: "Beagle", age: "3" }],
  holidaySlot: { holidayDateId: "h1", startTime },
  language: "en",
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
  ...extra,
});

const statuses = async (
  repositories: Awaited<ReturnType<typeof setup>>["repositories"],
) => {
  const found = await repositories.holidayDates.get("h1");
  return found.ok ? found.value?.slots.map((s) => s.status) : undefined;
};

const storedCount = async (
  repositories: Awaited<ReturnType<typeof setup>>["repositories"],
) => {
  let count = 0;
  for (const id of ["id-1", "id-2", "id-3"]) {
    const found = await repositories.bookings.get(id);
    if (found.ok && found.value) count += 1;
  }
  return count;
};

describe("requestSession, Holiday mini", () => {
  it("F-14 AC-030 holds the slot and stores the booking with the date and slot start", async () => {
    const { repositories, context } = await setup();
    const result = await requestSession(slotRequest(), context());
    expect(result).toEqual({ ok: true, value: { bookingId: "id-1" } });
    expect(await statuses(repositories)).toEqual([
      "held",
      "held",
      "booked",
      "closed",
    ]);
    const stored = await repositories.bookings.get("id-1");
    expect(stored).toMatchObject({
      ok: true,
      value: {
        status: "requested",
        holidaySlot: { holidayDateId: "h1", startTime: "10:00" },
      },
    });
    const date = await repositories.holidayDates.get("h1");
    expect(date).toMatchObject({ ok: true, value: { version: 1 } });
  });

  it("F-14 AC-032 revalidates the holiday pages after the hold", async () => {
    const { revalidate, context } = await setup();
    await requestSession(slotRequest(), context());
    expect(revalidate).toHaveBeenCalledWith(["holidays"]);
  });

  it("F-14 AC-031 two simultaneous requests store one booking and one hold", async () => {
    const { repositories, context } = await setup();
    const [a, b] = await Promise.all([
      requestSession(slotRequest("10:00", "a@x.com"), context()),
      requestSession(slotRequest("10:00", "b@x.com"), context()),
    ]);
    const results = [a, b];
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok)).toEqual([
      { ok: false, error: { code: "slot_taken" } },
    ]);
    expect(await storedCount(repositories)).toBe(1);
    expect(await statuses(repositories)).toEqual([
      "held",
      "held",
      "booked",
      "closed",
    ]);
  });

  it("F-14 AC-031 a later request for a held slot gets slot_taken", async () => {
    const { repositories, context } = await setup();
    await requestSession(slotRequest(), context());
    const second = await requestSession(
      slotRequest("10:00", "b@x.com"),
      context(),
    );
    expect(second).toEqual({ ok: false, error: { code: "slot_taken" } });
    expect(await storedCount(repositories)).toBe(1);
  });

  it("F-14 AC-033 frees the slot again when the booking write fails", async () => {
    const { repositories, revalidate, context } = await setup();
    const failing = {
      ...repositories,
      bookings: {
        ...repositories.bookings,
        put: async () =>
          ({
            ok: false,
            error: { code: "unavailable", documentType: "booking" },
          }) as const,
      },
    };
    const result = await requestSession(slotRequest(), {
      ...context(),
      repositories: failing,
    });
    expect(result).toEqual({ ok: false, error: { code: "unavailable" } });
    expect(await statuses(repositories)).toEqual([
      "free",
      "held",
      "booked",
      "closed",
    ]);
    expect(revalidate).toHaveBeenCalledTimes(2);
    expect(await storedCount(repositories)).toBe(0);
  });

  it("F-14 AC-033 frees the slot again when the booking write throws", async () => {
    const { repositories, context } = await setup();
    const throwing = {
      ...repositories,
      bookings: {
        ...repositories.bookings,
        put: async () => {
          throw new Error("down");
        },
      },
    };
    const result = await requestSession(slotRequest(), {
      ...context(),
      repositories: throwing,
    });
    expect(result).toEqual({ ok: false, error: { code: "unavailable" } });
    expect((await statuses(repositories))?.[0]).toBe("free");
  });

  it("F-15 AC-039 frees the slot and removes the booking when the release write fails", async () => {
    const { repositories, context } = await setup();
    const throwing = {
      ...repositories,
      releases: {
        ...repositories.releases,
        put: async () => {
          throw new Error("down");
        },
      },
    };
    const result = await requestSession(slotRequest(), {
      ...context(),
      repositories: throwing,
    });
    expect(result).toEqual({ ok: false, error: { code: "unavailable" } });
    expect((await statuses(repositories))?.[0]).toBe("free");
    expect(await repositories.bookings.list()).toEqual({ ok: true, value: [] });
  });

  it("F-15 AC-039 keeps the slot held when the booking cannot be removed", async () => {
    const { repositories, context } = await setup();
    const throwing = {
      ...repositories,
      releases: {
        ...repositories.releases,
        put: async () => {
          throw new Error("down");
        },
      },
      bookings: {
        ...repositories.bookings,
        delete: async () => {
          throw new Error("down");
        },
      },
    };
    const result = await requestSession(slotRequest(), {
      ...context(),
      repositories: throwing,
    });
    expect(result).toEqual({ ok: false, error: { code: "unavailable" } });
    expect((await statuses(repositories))?.[0]).toBe("held");
  });

  it.each([
    ["held", "11:00", "slot_taken"],
    ["booked", "12:00", "slot_taken"],
    ["closed", "13:00", "slot_taken"],
    ["unknown", "15:00", "invalid_time"],
  ])("F-14 AC-009 refuses a %s slot", async (_name, startTime, code) => {
    const { repositories, context } = await setup();
    const result = await requestSession(slotRequest(startTime), context());
    expect(result).toMatchObject({ ok: false, error: { code } });
    expect(await storedCount(repositories)).toBe(0);
    expect(await statuses(repositories)).toEqual([
      "free",
      "held",
      "booked",
      "closed",
    ]);
  });

  it("F-14 AC-009 refuses a slot that has started", async () => {
    const { repositories, context } = await setup(
      dateDocument({ date: "2026-12-03", deliveryDate: "2026-12-05" }),
    );
    const result = await requestSession(slotRequest("10:00"), context());
    expect(result).toMatchObject({
      ok: false,
      error: { code: "slot_started" },
    });
    expect((await statuses(repositories))?.[0]).toBe("free");
  });

  it("F-14 AC-009 refuses a slot on an unpublished date", async () => {
    const { repositories, context } = await setup(
      dateDocument({ published: false }),
    );
    const result = await requestSession(slotRequest(), context());
    expect(result).toMatchObject({
      ok: false,
      error: { code: "holiday_date_not_published" },
    });
    expect((await statuses(repositories))?.[0]).toBe("free");
  });

  it("F-14 AC-009 refuses a slot on an unknown date", async () => {
    const { repositories, context } = await setup();
    const request = slotRequest("10:00", "ann@x.com", {
      holidaySlot: { holidayDateId: "nope", startTime: "10:00" },
    });
    const result = await requestSession(request, context());
    expect(result).toMatchObject({ ok: false, error: { code: "not_found" } });
    expect(await statuses(repositories)).toBeDefined();
  });

  it("F-14 AC-009 refuses date choices for the Holiday mini and a slot for another service", async () => {
    const { repositories, context } = await setup();
    const choices = await requestSession(
      slotRequest("10:00", "ann@x.com", {
        holidaySlot: undefined,
        preferredChoices: [{ date: "2026-12-12", band: "morning" }],
      }),
      context(),
    );
    expect(choices).toMatchObject({ ok: false });
    const other = await requestSession(
      slotRequest("10:00", "ann@x.com", { serviceId: standard.id }),
      context(),
    );
    expect(other).toMatchObject({
      ok: false,
      error: { code: "holiday_slot_not_allowed" },
    });
    expect((await statuses(repositories))?.[0]).toBe("free");
  });
});
