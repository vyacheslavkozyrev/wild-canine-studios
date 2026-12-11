import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_PRICING_SETTINGS,
  LAUNCH_SERVICES,
  PRICING_SETTINGS_ID,
  bookingTerms,
  type ReferrerDocument,
  type Service,
} from "@wcs/core";
import {
  HONEYPOT_FIELD,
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

const referrer = (active = true): ReferrerDocument => ({
  id: "r1",
  type: "referrer",
  name: "Groomer",
  contact: "g@example.com",
  code: "GROOMER-10",
  sharePercent: 15,
  active,
  updatedAt: at,
});

async function setup(options: { services?: Service[] } = {}) {
  const repositories = createMemoryRepositories();
  for (const service of options.services ?? [standard, holiday]) {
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
    referralDiscountPercent: 12,
    updatedAt: at,
  });
  await repositories.referrers.put(referrer());
  await publishReleaseTexts(repositories);
  const queue = createInMemoryReleaseCopyQueue();
  const guard = createRequestGuard<SessionReceipt>(() => now);
  let n = 0;
  const context = (address = "203.0.113.9") => ({
    repositories,
    guard,
    queue,
    address,
    now,
    newId: () => `id-${++n}`,
  });
  return { repositories, guard, context };
}

const valid = (extra: object = {}) => ({
  serviceId: standard.id,
  client: { name: "Ann Lee", email: "Ann@X.com", phone: "+1 847 555 0100" },
  location: "Elm Park",
  pets: [{ name: "Rex", breed: "Beagle", age: "3" }],
  concerns: "shy",
  preferredChoices: [{ date: "2026-12-12", band: "morning" }],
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

describe("requestSession", () => {
  it("F-14 AC-022 stores a requested booking with the terms from the service and settings", async () => {
    const { repositories, context } = await setup();
    const ok = await requestSession(valid(), context());
    expect(ok).toEqual({ ok: true, value: { bookingId: "id-1" } });
    const stored = await repositories.bookings.get("id-1");
    if (!stored.ok || !stored.value) throw new Error("not stored");
    const terms = bookingTerms(standard, {
      ...DEFAULT_PRICING_SETTINGS,
      referralDiscountPercent: 12,
    });
    expect(stored.value).toMatchObject({
      status: "requested",
      serviceId: standard.id,
      location: "Elm Park",
      concerns: "shy",
      language: "en",
      preferredChoices: [{ date: "2026-12-12", band: "morning" }],
      terms: terms.ok ? terms.value : undefined,
    });
    expect(stored.value.referral).toBeUndefined();
  });

  it("F-14 AC-022 refuses terms sent by the client instead of using them", async () => {
    const { repositories, context } = await setup();
    const result = await requestSession(
      valid({ terms: { depositCents: 1 } }),
      context(),
    );
    expect(result).toMatchObject({
      ok: false,
      error: { code: "unknown_field" },
    });
    expect(await repositories.bookings.get("id-1")).toEqual({
      ok: true,
      value: null,
    });
  });

  it("F-14 AC-020 records the referrer and the discount in force", async () => {
    const { repositories, context } = await setup();
    const result = await requestSession(
      valid({ referralCode: " groomer-10 " }),
      context(),
    );
    expect(result.ok).toBe(true);
    const stored = await repositories.bookings.get("id-1");
    expect(stored).toMatchObject({
      ok: true,
      value: { referral: { referrerId: "r1", discountPercent: 12 } },
    });
  });

  it.each([
    ["unknown code", "NOPE-1"],
    ["inactive referrer", "GROOMER-10"],
  ])(
    "F-14 AC-020 refuses a request with an invalid code (%s)",
    async (name, code) => {
      const { repositories, context } = await setup();
      if (name === "inactive referrer") {
        await repositories.referrers.put(referrer(false));
      }
      const result = await requestSession(
        valid({ referralCode: code }),
        context(),
      );
      expect(result).toEqual({
        ok: false,
        error: { code: "referral_code_invalid", path: ["referralCode"] },
      });
      expect(await repositories.bookings.get("id-1")).toEqual({
        ok: true,
        value: null,
      });
    },
  );

  it("F-14 AC-023 refuses an unknown service and stores nothing", async () => {
    const { repositories, context } = await setup();
    const result = await requestSession(
      valid({ serviceId: "unknown" }),
      context(),
    );
    expect(result).toEqual({
      ok: false,
      error: { code: "service_inactive", path: ["serviceId"] },
    });
    expect(await repositories.bookings.get("id-1")).toEqual({
      ok: true,
      value: null,
    });
  });

  it("F-14 AC-023 refuses an inactive service", async () => {
    const { context } = await setup({
      services: [{ ...standard, active: false }, holiday],
    });
    const result = await requestSession(valid(), context());
    expect(result).toMatchObject({
      ok: false,
      error: { code: "service_inactive" },
    });
  });

  it("F-14 AC-022 refuses an invalid request without storing", async () => {
    const { repositories, context } = await setup();
    const result = await requestSession(
      valid({ client: { name: "", email: "x", phone: "1" } }),
      context(),
    );
    expect(result.ok).toBe(false);
    expect(await repositories.bookings.get("id-1")).toEqual({
      ok: true,
      value: null,
    });
  });

  it("F-14 AC-027 returns the same receipt for an identical request and stores one booking", async () => {
    const { repositories, context } = await setup();
    const first = await requestSession(valid(), context());
    const second = await requestSession(
      valid({ client: valid().client }),
      context(),
    );
    expect(second).toEqual(first);
    expect(await repositories.bookings.get("id-2")).toEqual({
      ok: true,
      value: null,
    });
  });

  it("F-14 AC-035 refuses the sixth request from one address", async () => {
    const { context } = await setup();
    for (let i = 0; i < 5; i += 1) {
      await requestSession(valid({ serviceId: "unknown" }), context());
    }
    expect(await requestSession(valid(), context())).toEqual({
      ok: false,
      error: { code: "rate_limited" },
    });
  });

  it("F-14 AC-034 answers a filled honeypot with a receipt and stores nothing", async () => {
    const { repositories, guard, context } = await setup();
    const remember = vi.spyOn(guard, "rememberReceipt");
    const result = await requestSession(
      valid({ [HONEYPOT_FIELD]: "http://spam.example" }),
      context(),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(await repositories.bookings.get(result.value.bookingId)).toEqual({
      ok: true,
      value: null,
    });
    expect(remember).not.toHaveBeenCalled();
  });

  it("F-14 AC-034 accepts an empty honeypot field", async () => {
    const { context } = await setup();
    const result = await requestSession(
      valid({ [HONEYPOT_FIELD]: "" }),
      context(),
    );
    expect(result).toEqual({ ok: true, value: { bookingId: "id-1" } });
  });

  it("F-14 AC-029 returns unavailable and stores nothing when the write fails", async () => {
    const { repositories, context } = await setup();
    vi.spyOn(repositories.bookings, "put").mockResolvedValue({
      ok: false,
      error: { code: "unavailable", documentType: "booking" },
    });
    const result = await requestSession(valid(), context());
    expect(result).toEqual({ ok: false, error: { code: "unavailable" } });
    expect(await repositories.bookings.get("id-1")).toEqual({
      ok: true,
      value: null,
    });
  });

  it("F-14 AC-029 returns unavailable when a repository throws, and a retry can succeed", async () => {
    const { repositories, context } = await setup();
    const put = vi
      .spyOn(repositories.bookings, "put")
      .mockRejectedValueOnce(new Error("down"));
    expect(await requestSession(valid(), context())).toEqual({
      ok: false,
      error: { code: "unavailable" },
    });
    put.mockRestore();
    expect((await requestSession(valid(), context())).ok).toBe(true);
  });

  it("F-14 AC-028 logs nothing for a request", async () => {
    const { repositories, context } = await setup();
    const spies = (["log", "info", "warn", "error", "debug"] as const).map(
      (method) => vi.spyOn(console, method).mockImplementation(() => {}),
    );
    vi.spyOn(repositories.bookings, "put").mockRejectedValueOnce(
      new Error("down"),
    );
    await requestSession(valid({ referralCode: "NOPE-1" }), context());
    await requestSession(valid(), context());
    await requestSession(valid(), context());
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  describe("onStored", () => {
    it("F-14 AC-025 is called once with the stored booking", async () => {
      const { repositories, context } = await setup();
      const onStored = vi.fn();
      await requestSession(valid(), { ...context(), onStored });
      const stored = await repositories.bookings.get("id-1");
      expect(onStored).toHaveBeenCalledTimes(1);
      expect(onStored).toHaveBeenCalledWith(
        stored.ok ? stored.value : undefined,
        [],
        "pet_only",
      );
    });

    it("F-14 AC-025 is not called for a honeypot hit, a duplicate or a refusal", async () => {
      const { context } = await setup();
      const onStored = vi.fn();
      await requestSession(valid({ [HONEYPOT_FIELD]: "x" }), {
        ...context("203.0.113.1"),
        onStored,
      });
      await requestSession(valid({ serviceId: "nope" }), {
        ...context("203.0.113.2"),
        onStored,
      });
      expect(onStored).not.toHaveBeenCalled();
      await requestSession(valid(), { ...context("203.0.113.3"), onStored });
      await requestSession(valid(), { ...context("203.0.113.3"), onStored });
      expect(onStored).toHaveBeenCalledTimes(1);
    });

    it("F-14 AC-025 is not called when the write fails", async () => {
      const { repositories, context } = await setup();
      vi.spyOn(repositories.bookings, "put").mockResolvedValue({
        ok: false,
        error: { code: "unavailable", documentType: "booking" },
      });
      const onStored = vi.fn();
      await requestSession(valid(), { ...context(), onStored });
      expect(onStored).not.toHaveBeenCalled();
    });

    it("F-14 AC-026 a throwing or rejecting hook does not fail the request", async () => {
      const { context } = await setup();
      const thrown = await requestSession(valid(), {
        ...context("203.0.113.4"),
        onStored: () => {
          throw new Error("boom");
        },
      });
      const rejected = await requestSession(valid({ location: "Oak Park" }), {
        ...context("203.0.113.5"),
        onStored: () => Promise.reject(new Error("boom")),
      });
      expect(thrown.ok).toBe(true);
      expect(rejected.ok).toBe(true);
    });
  });
});
