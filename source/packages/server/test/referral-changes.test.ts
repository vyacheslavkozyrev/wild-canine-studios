import { describe, expect, it } from "vitest";
import {
  DEFAULT_PRICING_SETTINGS,
  LAUNCH_SERVICES,
  PRICING_SETTINGS_ID,
  type ReferralShareDocument,
} from "@wcs/core";
import {
  createContentChanges,
  createMemoryRepositories,
  createReferralChanges,
  type Repositories,
} from "../src/index";

const at = "2026-12-08T10:00:00.000Z";
const later = "2026-12-09T10:00:00.000Z";
const referrer = {
  name: "Pat Groomer",
  contact: "pat@example.com",
  code: "pat-10",
  sharePercent: 10,
  active: true,
};

async function setup(wrap: (r: Repositories) => Repositories = (r) => r) {
  const memory = createMemoryRepositories();
  let made = 0;
  const changes = createReferralChanges(wrap(memory), () => `id-${++made}`);
  return { memory, changes };
}

const share = (
  referrerId: string,
  amountCents: number,
  n = 1,
): ReferralShareDocument => ({
  id: `share-${referrerId}-${n}`,
  type: "referralShare",
  referrerId,
  bookingId: `booking-${n}`,
  amountCents,
  earnedAt: at,
  updatedAt: at,
});

async function withReferrer() {
  const s = await setup();
  const saved = await s.changes.saveReferrer(referrer, at);
  if (!saved.ok) throw new Error("add");
  return { ...s, id: saved.value.id };
}

describe("F-13 AC-003 saving a referrer", () => {
  it("F-13 AC-003 adds a referrer with the code in upper case", async () => {
    const { changes, memory } = await setup();
    const result = await changes.saveReferrer(referrer, at);
    expect(result).toMatchObject({
      ok: true,
      value: { id: "id-1", type: "referrer", code: "PAT-10", updatedAt: at },
    });
    const list = await memory.referrers.list();
    expect(list.ok && list.value).toHaveLength(1);
  });

  it("F-13 AC-003 edits a stored referrer, keeping its own code", async () => {
    const { changes, memory, id } = await withReferrer();
    const result = await changes.saveReferrer(
      { ...referrer, id, name: "Pat B.", active: false },
      later,
    );
    expect(result).toMatchObject({
      ok: true,
      value: { id, name: "Pat B.", active: false, updatedAt: later },
    });
    const list = await memory.referrers.list();
    expect(list.ok && list.value).toHaveLength(1);
  });

  it("F-13 AC-003 refuses a code another referrer has, in any case, and writes nothing", async () => {
    const { changes, memory } = await withReferrer();
    const result = await changes.saveReferrer(
      { ...referrer, name: "Other", code: "Pat-10" },
      later,
    );
    expect(result).toEqual({
      ok: false,
      error: { code: "referral_code_duplicate", path: ["code"] },
    });
    const list = await memory.referrers.list();
    expect(list.ok && list.value).toHaveLength(1);
  });

  it("F-13 AC-003 refuses editing an unknown id", async () => {
    const { changes } = await setup();
    expect(
      await changes.saveReferrer({ ...referrer, id: "missing" }, at),
    ).toEqual({ ok: false, error: { code: "not_found" } });
  });

  it.each([
    ["a bad code", { ...referrer, code: "a!" }, "referral_code_invalid"],
    ["a share of 101", { ...referrer, sharePercent: 101 }, "invalid_percent"],
    ["a missing name", { ...referrer, name: "" }, "required"],
  ])("F-13 AC-003 refuses %s and writes nothing", async (_, input, code) => {
    const { changes, memory } = await setup();
    const result = await changes.saveReferrer(input, at);
    expect(result).toMatchObject({ ok: false, error: { code } });
    const list = await memory.referrers.list();
    expect(list.ok && list.value).toEqual([]);
  });

  it("F-13 AC-003 reports a failing repository as unavailable", async () => {
    const { changes } = await setup((r) => ({
      ...r,
      referrers: {
        ...r.referrers,
        list: () => Promise.reject(new Error("down")),
      },
    }));
    expect(await changes.saveReferrer(referrer, at)).toEqual({
      ok: false,
      error: { code: "unavailable", documentType: "referrer" },
    });
  });
});

describe("F-13 AC-004 recording a payout", () => {
  const payout = { date: "2026-12-08", amountCents: 1500, note: "Check 12" };

  it("F-13 AC-004 records a payout up to what is owed", async () => {
    const { changes, memory, id } = await withReferrer();
    await memory.referralShares.append(share(id, 2000));
    const result = await changes.recordPayout(id, payout, at);
    expect(result).toMatchObject({
      ok: true,
      value: {
        type: "payout",
        referrerId: id,
        amountCents: 1500,
        paidAt: "2026-12-08",
        note: "Check 12",
      },
    });
  });

  it("F-13 AC-004 refuses more than is owed after an earlier payout", async () => {
    const { changes, memory, id } = await withReferrer();
    await memory.referralShares.append(share(id, 2000));
    await changes.recordPayout(id, payout, at);
    const result = await changes.recordPayout(
      id,
      { date: "2026-12-09", amountCents: 501 },
      later,
    );
    expect(result).toEqual({
      ok: false,
      error: { code: "payout_exceeds_owed", path: ["amountCents"] },
    });
    const list = await memory.payouts.listByReferrer(id);
    expect(list.ok && list.value).toHaveLength(1);
  });

  it("F-13 AC-004 allows paying exactly what is owed", async () => {
    const { changes, memory, id } = await withReferrer();
    await memory.referralShares.append(share(id, 500));
    expect(
      (await changes.recordPayout(id, { ...payout, amountCents: 500 }, at)).ok,
    ).toBe(true);
  });

  it("F-13 AC-004 accepts a turned-off referrer", async () => {
    const { changes, memory, id } = await withReferrer();
    await changes.saveReferrer({ ...referrer, id, active: false }, at);
    await memory.referralShares.append(share(id, 2000));
    expect((await changes.recordPayout(id, payout, at)).ok).toBe(true);
  });

  it.each([
    ["zero", 0],
    ["negative", -5],
    ["fractional", 10.5],
  ])("F-13 AC-004 refuses an amount that is %s", async (_, amountCents) => {
    const { changes, memory, id } = await withReferrer();
    await memory.referralShares.append(share(id, 2000));
    expect(
      await changes.recordPayout(id, { ...payout, amountCents }, at),
    ).toMatchObject({ ok: false, error: { code: "invalid_amount" } });
  });

  it("F-13 AC-004 refuses an unknown referrer", async () => {
    const { changes } = await setup();
    expect(await changes.recordPayout("missing", payout, at)).toEqual({
      ok: false,
      error: { code: "not_found" },
    });
  });

  it("F-13 AC-004 reports a failing repository as unavailable", async () => {
    const { memory, id } = await withReferrer();
    await memory.referralShares.append(share(id, 2000));
    const failing = createReferralChanges({
      ...memory,
      payouts: {
        ...memory.payouts,
        append: () => Promise.reject(new Error("down")),
      },
    });
    expect(await failing.recordPayout(id, payout, at)).toEqual({
      ok: false,
      error: { code: "unavailable", documentType: "payout" },
    });
  });
});

describe("F-13 AC-005 saving the discount rate", () => {
  const settings = {
    ...DEFAULT_PRICING_SETTINGS,
    id: PRICING_SETTINGS_ID,
    type: "pricingSettings",
    updatedAt: at,
  } as const;

  async function ratesSetup(depositCents?: number) {
    const memory = createMemoryRepositories();
    await memory.pricingSettings.put(
      depositCents === undefined ? settings : { ...settings, depositCents },
    );
    for (const service of LAUNCH_SERVICES) {
      await memory.services.put({ ...service, type: "service", updatedAt: at });
    }
    const calls: (readonly string[])[] = [];
    const changes = createContentChanges(memory, (tags) => {
      calls.push(tags);
    });
    return { memory, changes, calls };
  }

  it("F-13 AC-005 saves the rate, keeps the other settings and revalidates the catalog", async () => {
    const { memory, changes, calls } = await ratesSetup();
    const result = await changes.saveDiscountRate(20, later);
    expect(result).toMatchObject({
      ok: true,
      value: {
        ...DEFAULT_PRICING_SETTINGS,
        referralDiscountPercent: 20,
        updatedAt: later,
      },
    });
    expect(calls).toEqual([["catalog"]]);
    const stored = await memory.pricingSettings.get();
    expect(stored.ok && stored.value?.referralDiscountPercent).toBe(20);
  });

  it.each([-1, 51, 10.5, "10", null])(
    "F-13 AC-005 refuses the rate %j and writes nothing",
    async (percent) => {
      const { memory, changes, calls } = await ratesSetup();
      expect(await changes.saveDiscountRate(percent, later)).toMatchObject({
        ok: false,
        error: { code: "invalid_percent" },
      });
      const stored = await memory.pricingSettings.get();
      expect(stored.ok && stored.value?.referralDiscountPercent).toBe(
        DEFAULT_PRICING_SETTINGS.referralDiscountPercent,
      );
      expect(calls).toEqual([]);
    },
  );

  it("F-13 AC-005 refuses a rate that puts a service below the deposit, naming it", async () => {
    const { changes, calls } = await ratesSetup(9000);
    expect(await changes.saveDiscountRate(50, later)).toEqual({
      ok: false,
      error: {
        code: "price_below_deposit",
        path: ["services", "holiday-mini", "priceCents"],
      },
    });
    expect(calls).toEqual([]);
  });

  it("F-13 AC-005 accepts a rate of 0 and of 50", async () => {
    const { changes } = await ratesSetup();
    expect((await changes.saveDiscountRate(0, later)).ok).toBe(true);
    expect((await changes.saveDiscountRate(50, later)).ok).toBe(true);
  });

  it("F-13 AC-005 reports missing pricing settings as not_found", async () => {
    const changes = createContentChanges(createMemoryRepositories(), () => {});
    expect(await changes.saveDiscountRate(10, later)).toEqual({
      ok: false,
      error: { code: "not_found" },
    });
  });
});
