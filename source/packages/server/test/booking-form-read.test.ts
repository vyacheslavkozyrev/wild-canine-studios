import { describe, expect, it } from "vitest";
import {
  DEFAULT_PRICING_SETTINGS,
  LAUNCH_SERVICES,
  PRICING_SETTINGS_ID,
  type HolidayDateDocument,
  type ReferrerDocument,
} from "@wcs/core";
import {
  bookingFormData,
  checkReferralCode,
  createMemoryRepositories,
  createRequestGuard,
  type Repositories,
} from "../src/index";
import * as samples from "./contracts/samples";

const now = new Date("2026-12-03T18:00:00Z");
const at = now.toISOString();

const date = (
  id: string,
  day: string,
  extra: Partial<HolidayDateDocument> = {},
): HolidayDateDocument => ({
  id,
  type: "holidayDate",
  date: day,
  deliveryDate: "2026-12-30",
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

const referrer: ReferrerDocument = {
  id: "r1",
  type: "referrer",
  name: "Dana Referrer",
  contact: "dana@example.com",
  code: "DANA10",
  sharePercent: 10,
  active: true,
  updatedAt: at,
};

async function setup(): Promise<Repositories> {
  const repositories = createMemoryRepositories();
  await repositories.studioSettings.put(samples.studioSettings);
  await repositories.pricingSettings.put({
    ...DEFAULT_PRICING_SETTINGS,
    id: PRICING_SETTINGS_ID,
    type: "pricingSettings",
    updatedAt: at,
  });
  const [first, second, third] = LAUNCH_SERVICES;
  if (!first || !second || !third) throw new Error("three launch services");
  for (const service of [{ ...second, active: false }, third, first]) {
    await repositories.services.put({
      ...service,
      type: "service",
      updatedAt: at,
    });
  }
  await repositories.holidayDates.put(date("h1", "2026-12-20"));
  await repositories.holidayDates.put(
    date("h2", "2026-12-12", { deliveryDate: "2026-12-26" }),
  );
  await repositories.holidayDates.put(
    date("h3", "2026-12-27", { published: false }),
  );
  await repositories.referrers.put(referrer);
  return repositories;
}

const down = () => Promise.reject(new Error("down"));

describe("F-14 booking form read", () => {
  it("F-14 AC-002 AC-004 lists the active services in sort order with name, price and kind", async () => {
    const result = await bookingFormData(await setup(), now);
    if (!result.ok) throw new Error("expected data");
    const expected = LAUNCH_SERVICES.slice(0, 3)
      .filter((s, index) => index !== 1)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((s) => ({
        id: s.id,
        name: s.name,
        priceCents: s.priceCents,
        kind: s.availability,
      }));
    expect(result.value.services).toEqual(expected);
    expect(result.value.services.length).toBeGreaterThan(0);
  });

  it("F-14 AC-007 returns only the free slots, with date, window and delivery date and no status", async () => {
    const result = await bookingFormData(await setup(), now);
    if (!result.ok) throw new Error("expected data");
    expect(result.value.holidaySlots).toEqual([
      {
        holidayDateId: "h2",
        date: "2026-12-12",
        startTime: "10:00",
        endTime: "10:30",
        deliveryDate: "2026-12-26",
      },
      {
        holidayDateId: "h1",
        date: "2026-12-20",
        startTime: "10:00",
        endTime: "10:30",
        deliveryDate: "2026-12-30",
      },
    ]);
    expect(JSON.stringify(result.value.holidaySlots)).not.toMatch(
      /status|held|booked|closed|clientName|email/,
    );
  });

  it("F-14 AC-007 offers no slots when no date is published", async () => {
    const repositories = createMemoryRepositories();
    await repositories.studioSettings.put(samples.studioSettings);
    await repositories.pricingSettings.put(samples.pricingSettings);
    const result = await bookingFormData(repositories, now);
    expect(result).toMatchObject({ ok: true, value: { holidaySlots: [] } });
  });

  it("F-14 AC-008 returns the discount percent and the service-area statement", async () => {
    const result = await bookingFormData(await setup(), now);
    if (!result.ok) throw new Error("expected data");
    expect(result.value.discountPercent).toBe(
      DEFAULT_PRICING_SETTINGS.referralDiscountPercent,
    );
    expect(result.value.serviceArea).toEqual(
      samples.studioSettings.serviceArea.statement,
    );
  });

  it("F-15 AC-002 AC-007 returns the published rules and release in both languages with their versions", async () => {
    const r = await setup();
    for (const policyId of ["rules", "release"] as const) {
      await r.policyVersions.createDraft(
        {
          policyId,
          version: "v0.1",
          legalReview: "pending",
          title: { en: `${policyId} title`, es: `${policyId} título` },
          body: { en: `${policyId} text`, es: `${policyId} texto` },
        },
        at,
      );
      await r.policyVersions.publish(policyId, "v0.1", "pending", at);
    }
    const result = await bookingFormData(r, now);
    if (!result.ok) throw new Error("expected data");
    expect(result.value.texts).toEqual({
      rules: {
        version: "v0.1",
        title: { en: "rules title", es: "rules título" },
        body: { en: "rules text", es: "rules texto" },
      },
      release: {
        version: "v0.1",
        title: { en: "release title", es: "release título" },
        body: { en: "release text", es: "release texto" },
      },
    });
  });

  it("F-15 AC-002 gives no texts, and still the form, when the policy versions cannot be read", async () => {
    const r = await setup();
    const result = await bookingFormData(
      { ...r, policyVersions: { ...r.policyVersions, list: down } },
      now,
    );
    expect(result).toMatchObject({ ok: true, value: { texts: null } });
  });

  it("F-14 AC-032 reports unreadable data as unavailable, never throwing", async () => {
    const r = await setup();
    const broken: Repositories[] = [
      { ...r, services: { ...r.services, list: down } },
      { ...r, holidayDates: { ...r.holidayDates, list: down } },
      { ...r, pricingSettings: { ...r.pricingSettings, get: down } },
      { ...r, studioSettings: { ...r.studioSettings, get: down } },
    ];
    for (const repositories of broken) {
      expect(await bookingFormData(repositories, now)).toEqual({
        ok: false,
        error: { code: "unavailable" },
      });
    }
  });
});

describe("F-14 public referral-code check", () => {
  it("F-14 AC-008 answers valid with the discount, or invalid without saying why", async () => {
    const repositories = await setup();
    const guard = createRequestGuard(() => now);
    const context = { repositories, guard, address: "203.0.113.9" };
    expect(await checkReferralCode("DANA10", context)).toEqual({
      ok: true,
      valid: true,
      discountPercent: DEFAULT_PRICING_SETTINGS.referralDiscountPercent,
    });
    expect(await checkReferralCode("NOPE", context)).toEqual({
      ok: true,
      valid: false,
    });
    await repositories.referrers.put({ ...referrer, active: false });
    expect(await checkReferralCode("DANA10", context)).toEqual({
      ok: true,
      valid: false,
    });
  });

  it("F-14 AC-021 is rate limited from the sixth check in an hour", async () => {
    const repositories = await setup();
    const guard = createRequestGuard(() => now);
    const context = { repositories, guard, address: "203.0.113.9" };
    for (let i = 0; i < 5; i += 1) {
      expect((await checkReferralCode("NOPE", context)).ok).toBe(true);
    }
    expect(await checkReferralCode("DANA10", context)).toEqual({
      ok: false,
      error: { code: "rate_limited" },
    });
    expect(
      (
        await checkReferralCode("DANA10", {
          ...context,
          address: "198.51.100.1",
        })
      ).ok,
    ).toBe(true);
  });

  it("F-14 AC-032 reports an unreadable store as unavailable", async () => {
    const r = await setup();
    const result = await checkReferralCode("DANA10", {
      repositories: { ...r, referrers: { ...r.referrers, list: down } },
      guard: createRequestGuard(() => now),
      address: "203.0.113.9",
    });
    expect(result).toEqual({ ok: false, error: { code: "unavailable" } });
  });
});
