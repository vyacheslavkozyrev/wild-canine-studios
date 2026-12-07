import { describe, expect, expectTypeOf, it } from "vitest";
import {
  validateBookingRequest,
  type BookingRequest,
} from "../../src/schemas/booking-request";

const now = new Date("2026-12-03T12:00:00Z");
const t1 = "2026-12-10T15:00:00Z";
const client = {
  name: "Ann Lee",
  email: "ann@x.com",
  phone: "+1 847 555-0100",
};
const rex = { name: "Rex", breed: "Beagle", age: "3 years" };
const signature = {
  fullName: "Ann Lee",
  consent: true,
  textVersion: "1.0",
  rulesAccepted: true,
};
const base = {
  serviceId: "standard",
  client,
  location: "12 Elm St, Buffalo Grove",
  pets: [rex],
  concerns: "Shy with strangers",
  preferredTimes: [t1, "2026-12-11T10:00:00-06:00"],
  release: { choice: "pet_only", partnerSharing: { share: false } },
  signature,
  childrenFirstNames: ["Mia"],
  otherAdults: [{ name: "Bob Ray", email: "bob@x.com" }],
  referralCode: " groomer-10 ",
  language: "es",
  adultConfirmed: true,
};
const slot = { holidayDateId: "h1", startTime: "09:20" };
const noTimes = { preferredTimes: undefined };
const x = (n: number) => "x".repeat(n + 1);
const times = (...t: string[]) => ({ preferredTimes: t });
const cl = (o: object) => ({ client: { ...client, ...o } });
const pet = (o: object) => ({ pets: [{ ...rex, ...o }] });
const sig = (o: object) => ({ signature: { ...signature, ...o } });
const hol = (o: object) => ({ ...noTimes, holidaySlot: { ...slot, ...o } });
const adult = (o: object) => ({ otherAdults: [{ name: "Bob Ray", ...o }] });

describe("F-04 booking request schema", () => {
  it("F-04 AC-040 accepts a full any-date request", () => {
    expect(validateBookingRequest(base, now)).toMatchObject({
      ok: true,
      value: {
        preferredTimes: [
          new Date("2026-12-10T15:00:00Z"),
          new Date("2026-12-11T16:00:00Z"),
        ],
        referralCode: "GROOMER-10",
      },
    });
  });

  it("F-04 AC-040 accepts a holiday request with only the required fields", () => {
    const minimal = {
      ...base,
      ...hol({}),
      concerns: undefined,
      childrenFirstNames: undefined,
      otherAdults: undefined,
      referralCode: undefined,
    };
    expect(validateBookingRequest(minimal, now)).toMatchObject({
      ok: true,
      value: { preferredTimes: [], childrenFirstNames: [], otherAdults: [] },
    });
  });

  it.each([
    ["serviceId", "required", { serviceId: undefined }],
    ["client", "invalid_input", { client: undefined }],
    ["client.name", "required", cl({ name: " " })],
    ["client.name", "too_long", cl({ name: x(100) })],
    ["client.email", "invalid_email", cl({ email: "ann@" })],
    ["client.email", "too_long", cl({ email: `${x(250)}@x.co` })],
    ["client.phone", "invalid_phone", cl({ phone: "call me" })],
    ["client.phone", "invalid_phone", cl({ phone: "(--- ---)" })],
    ["client.phone", "too_long", cl({ phone: "1".repeat(21) })],
    ["location", "required", { location: undefined }],
    ["location", "too_long", { location: x(300) }],
    ["pets", "invalid_count", { pets: [] }],
    ["pets", "invalid_count", { pets: Array(11).fill(rex) }],
    ["pets.0.breed", "required", pet({ breed: undefined })],
    ["pets.0.age", "too_long", pet({ age: x(60) })],
    ["concerns", "too_long", { concerns: x(2000) }],
    ["notes", "too_long", { notes: x(2000) }],
    ["preferredTimes", "date_choice_required", noTimes],
    ["preferredTimes", "date_choice_conflict", { holidaySlot: slot }],
    ["preferredTimes", "invalid_count", times()],
    ["preferredTimes", "invalid_count", times(...Array(4).fill(t1))],
    ["preferredTimes.0", "invalid_time", times("2026-12-10T15:00:00")],
    ["preferredTimes.0", "invalid_time", times("2027-02-30T10:00:00Z")],
    ["preferredTimes.0", "time_in_past", times("2026-12-03T12:00:00Z")],
    ["holidaySlot.startTime", "invalid_time", hol({ startTime: "9:20" })],
    ["holidaySlot.holidayDateId", "required", hol({ holidayDateId: "" })],
    ["release", "invalid_input", { release: undefined }],
    ["release.choice", "release_choice_required", { release: { choice: 1 } }],
    ["signature", "invalid_input", { signature: undefined }],
    [
      "signature.rulesAccepted",
      "rules_not_accepted",
      sig({ rulesAccepted: 0 }),
    ],
    ["signature.fullName", "invalid_text", sig({ fullName: "A" })],
    ["childrenFirstNames.0", "too_long", { childrenFirstNames: [x(50)] }],
    ["otherAdults.0.email", "required", adult({})],
    ["otherAdults.0.email", "invalid_email", adult({ email: "bob" })],
    ["referralCode", "referral_code_invalid", { referralCode: "a!" }],
    ["language", "invalid_language", { language: undefined }],
    ["language", "invalid_language", { language: "fr" }],
    ["adultConfirmed", "age_not_confirmed", { adultConfirmed: false }],
  ] as const)("F-04 AC-040 rejects %s with %s (%#)", (at, code, change) => {
    const path = at.split(".").map((k) => (/^\d+$/.test(k) ? Number(k) : k));
    const result = validateBookingRequest({ ...base, ...change }, now);
    expect(result).toEqual({ ok: false, error: { code, path } });
  });

  it("F-11 AC-002 a request body with terms does not set them", () => {
    const terms = {
      serviceId: "standard",
      name: { en: "Standard", es: "Estándar" },
      sessionMinutes: 60,
      photoCount: 15,
      priceCents: 100,
      depositCents: 0,
      extraPhotoCents: 0,
      referralDiscountPercent: 100,
      deliveryDays: 1,
    };
    const result = validateBookingRequest({ ...base, terms }, now);
    expect(result.ok).toBe(true);
    expect(result.ok && "terms" in result.value).toBe(false);
  });

  it("F-11 AC-002 the booking request type has no terms", () => {
    expectTypeOf<BookingRequest>().not.toHaveProperty("terms");
  });

  it("F-04 AC-045 a rejected request carries no submitted value", () => {
    const input = { ...base, ...cl({ email: "ann-secret@" }) };
    const result = validateBookingRequest(input, now);
    expect(JSON.stringify(result)).not.toContain("ann-secret");
  });
});
