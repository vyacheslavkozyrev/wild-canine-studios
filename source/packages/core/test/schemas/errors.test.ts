import { describe, expect, it } from "vitest";
import type { Result } from "../../src/result";
import { validateApproval, validateDecline } from "../../src/schemas/approval";
import { validateBookingRequest as booking } from "../../src/schemas/booking-request";
import { formatError } from "../../src/schemas/errors";
import { validateReviewSubmission as review } from "../../src/schemas/review-submission";
import { validateSelection } from "../../src/schemas/selection";
import { validateSignature } from "../../src/schemas/signature";

const now = new Date("2026-12-03T12:00:00Z");
const name = "Zelda Quillfeather";
const address = "742 Evergreen Terrace";
const pii = { name, address, email: "zelda.q@@nowhere", pet: "Bartholomew" };
const more = {
  code: "SECRET-77!",
  photo: "photo-zz-9",
  past: "1999-01-01T00:00:00Z",
};
const values = Object.values({ ...pii, ...more });
const long = (value: string) => `${value} `.repeat(400);
const client = { name, email: "z@x.com", phone: "+1 847 555-0100" };
const request = (change: object) => ({
  serviceId: "standard",
  client,
  location: address,
  pets: [{ name: pii.pet, breed: "Beagle", age: "3" }],
  preferredTimes: ["2026-12-10T15:00:00Z"],
  release: { choice: "private", partnerSharing: { share: false } },
  signature: {
    fullName: name,
    consent: true,
    textVersion: "1",
    rulesAccepted: true,
  },
  language: "en",
  adultConfirmed: true,
  ...change,
});
const form = (change: object) => ({
  rating: 5,
  text: address,
  shownName: name,
  disclosures: { receivedDiscountOrGift: false, connectedToBusiness: false },
  adultConfirmed: true,
  ...change,
});

const failures: [string, Result<unknown>][] = [
  [
    "client.email",
    booking(request({ client: { ...client, email: pii.email } }), now),
  ],
  ["location", booking(request({ location: long(address) }), now)],
  [
    "pets.0.name",
    booking(
      request({ pets: [{ ...request({}).pets[0], name: long(pii.pet) }] }),
      now,
    ),
  ],
  ["referralCode", booking(request({ referralCode: more.code }), now)],
  ["preferredTimes.0", booking(request({ preferredTimes: [more.past] }), now)],
  ["fullName", validateSignature({ fullName: long(name) }, "client")],
  ["agreedTime", validateApproval({ agreedTime: more.past }, false, now)],
  ["note", validateDecline({ note: long(address) })],
  ["photoIds.0", validateSelection({ photoIds: [more.photo] }, ["p1"], 1)],
  ["text", review(form({ text: long(address) }), now)],
  ["shownName", review(form({ shownName: long(name) }), now)],
];

describe("F-04 errors without values", () => {
  it.each(failures)(
    "F-04 AC-045 the error at %s holds only the path and the code",
    (path, result) => {
      if (result.ok) throw new Error("expected a failure");
      expect(result.error.path?.join(".")).toBe(path);
      const text = `${JSON.stringify(result)} ${formatError(result.error)}`;
      for (const value of values) expect(text).not.toContain(value);
      expect(Object.keys(result.error).sort()).toEqual(["code", "path"]);
    },
  );

  it("F-04 AC-045 formats an error as its path and code", () => {
    expect(formatError({ code: "required", path: ["pets", 0, "name"] })).toBe(
      "pets.0.name: required",
    );
    expect(formatError({ code: "invalid_input" })).toBe("invalid_input");
  });
});
