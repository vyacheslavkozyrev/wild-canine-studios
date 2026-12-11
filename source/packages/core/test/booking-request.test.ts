import { describe, expect, it } from "vitest";
import type { Referrer, Service } from "../src/index";
import {
  DEFAULT_PRICING_SETTINGS,
  LAUNCH_SERVICES,
  buildRequestedBooking,
  bookingTerms,
  requestFingerprint,
  resolveReferralCode,
  validateBookingDocument,
  validateSessionRequest,
} from "../src/index";

const [holiday, , standard] = LAUNCH_SERVICES as [Service, Service, Service];
const settings = DEFAULT_PRICING_SETTINGS;
const now = new Date("2026-12-03T18:00:00Z");
const referrers: Referrer[] = [
  {
    id: "r1",
    name: "N",
    contact: "c",
    code: "GROOMER-10",
    sharePercent: 15,
    active: true,
  },
];

function request(extra: object = {}) {
  const parsed = validateSessionRequest(
    {
      serviceId: standard.id,
      client: { name: "Ann Lee", email: "Ann@X.com", phone: "+1 847 555 0100" },
      location: "Elm Park",
      pets: [{ name: "Rex", breed: "Beagle", age: "3" }],
      concerns: "shy",
      notes: "n",
      preferredChoices: [
        { date: "2026-12-12", band: "morning" },
        { date: "2026-12-10", band: "golden_hour" },
      ],
      language: "es",
      adultConfirmed: true,
      rulesAccepted: true,
      rulesTextVersion: "1",
      release: {
        choice: "pet_only",
        partnerSharing: { share: false },
        releaseTextVersion: "1",
      },
      signature: { fullName: "Ann Lee", consent: true },
      childrenFirstNames: [],
      otherAdults: [],
      ...extra,
    },
    now,
  );
  if (!parsed.ok) throw new Error("fixture invalid");
  return parsed.value;
}

describe("F-14 booking request build", () => {
  it("F-14 AC-022 builds a requested booking with the terms in force", () => {
    const built = buildRequestedBooking(
      request(),
      standard,
      settings,
      undefined,
      now,
      "b1",
    );
    expect(built).toMatchObject({
      ok: true,
      value: {
        id: "b1",
        type: "booking",
        status: "requested",
        serviceId: standard.id,
        location: "Elm Park",
        concerns: "shy",
        notes: "n",
        language: "es",
        preferredTimes: [],
        reschedules: [],
        createdAt: "2026-12-03T18:00:00.000Z",
        updatedAt: "2026-12-03T18:00:00.000Z",
      },
    });
    if (!built.ok) return;
    expect(built.value.referral).toBeUndefined();
    expect(built.value.holidaySlot).toBeUndefined();
    expect(built.value.preferredChoices).toHaveLength(2);
    expect(built.value.terms).toEqual(
      (bookingTerms(standard, settings) as { value: unknown }).value,
    );
    expect(validateBookingDocument(built.value).ok).toBe(true);
  });

  it("F-14 AC-022 ignores terms sent by the client", () => {
    const sent = { ...request(), terms: { priceCents: 1 } } as never;
    const built = buildRequestedBooking(
      sent,
      standard,
      settings,
      undefined,
      now,
      "b1",
    );
    expect(built).toMatchObject({
      ok: true,
      value: { terms: { priceCents: standard.priceCents } },
    });
  });

  it("F-14 AC-020 stores the referrer and the rate in force", () => {
    const referral = resolveReferralCode(" groomer-10 ", referrers, settings);
    if (!referral.ok) throw new Error("fixture invalid");
    const built = buildRequestedBooking(
      request(),
      standard,
      settings,
      referral.value,
      now,
      "b1",
    );
    expect(built).toMatchObject({
      ok: true,
      value: {
        referral: {
          referrerId: "r1",
          discountPercent: settings.referralDiscountPercent,
        },
      },
    });
  });

  it("F-14 AC-022 stores the held slot of a holiday service", () => {
    const slot = { holidayDateId: "h1", startTime: "09:20" };
    const req = request({
      serviceId: holiday.id,
      preferredChoices: undefined,
      holidaySlot: slot,
    });
    const built = buildRequestedBooking(
      req,
      holiday,
      settings,
      undefined,
      now,
      "b2",
    );
    expect(built).toMatchObject({ ok: true, value: { holidaySlot: slot } });
    if (built.ok) {
      expect(built.value.preferredChoices).toBeUndefined();
      expect(validateBookingDocument(built.value).ok).toBe(true);
    }
  });

  it.each([
    ["unknown", undefined],
    ["a different id", holiday],
    ["inactive", { ...standard, active: false }],
  ])("F-14 AC-023 refuses %s service as service_inactive", (_n, service) => {
    expect(
      buildRequestedBooking(request(), service, settings, undefined, now, "b1"),
    ).toEqual({
      ok: false,
      error: { code: "service_inactive", path: ["serviceId"] },
    });
  });

  it("F-14 AC-023 refuses a date choice the service does not take", () => {
    const slot = { holidayDateId: "h1", startTime: "09:20" };
    const req = request({ preferredChoices: undefined, holidaySlot: slot });
    expect(
      buildRequestedBooking(req, standard, settings, undefined, now, "b1"),
    ).toMatchObject({ ok: false, error: { code: "holiday_slot_not_allowed" } });
    expect(
      buildRequestedBooking(
        request({ serviceId: holiday.id }),
        holiday,
        settings,
        undefined,
        now,
        "b1",
      ),
    ).toMatchObject({
      ok: false,
      error: { code: "preferred_times_not_allowed" },
    });
  });

  it("F-14 AC-022 fingerprints the service, lower-cased email and sorted choices", () => {
    const a = requestFingerprint(request());
    const b = requestFingerprint(
      request({
        client: { name: "Other", email: "ann@x.com", phone: "+1 847 555 0100" },
        preferredChoices: [
          { date: "2026-12-10", band: "golden_hour" },
          { date: "2026-12-12", band: "morning" },
        ],
      }),
    );
    expect(a).toBe(b);
    expect(a).not.toBe(requestFingerprint(request({ serviceId: "other" })));
    expect(a).not.toBe(
      requestFingerprint(
        request({
          preferredChoices: [{ date: "2026-12-10", band: "morning" }],
        }),
      ),
    );
  });

  it("F-14 AC-022 the document validator refuses a wrong type and a bad status", () => {
    const built = buildRequestedBooking(
      request(),
      standard,
      settings,
      undefined,
      now,
      "b1",
    );
    if (!built.ok) throw new Error("fixture invalid");
    expect(validateBookingDocument({ ...built.value, type: "x" }).ok).toBe(
      false,
    );
    expect(validateBookingDocument({ ...built.value, status: "x" }).ok).toBe(
      false,
    );
    expect(
      validateBookingDocument({ ...built.value, id: undefined }),
    ).toMatchObject({
      ok: false,
      error: { code: "required", path: ["id"] },
    });
  });
});
