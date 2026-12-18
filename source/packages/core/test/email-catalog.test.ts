import { describe, expect, it } from "vitest";
import { EMAIL_MESSAGES, STUDIO_PLACEHOLDERS, emailMessage } from "../src";

const CLIENT_KEYS = [
  "booking-received",
  "release-copy",
  "release-signing-request",
  "booking-approved",
  "booking-declined",
  "booking-confirmed",
  "booking-cancelled-by-client",
  "booking-cancelled-by-studio",
  "gallery-published",
  "gallery-access-resent",
  "gallery-closing-reminder",
  "gallery-deletion-reminder",
  "delivery",
  "review-invitation",
];
const STUDIO_KEYS = [
  "new-booking-request",
  "booking-confirmed-studio",
  "release-signed-notice",
  "review-submitted",
];

describe("F-09 AC-001 the message catalog", () => {
  it("F-09 AC-001 lists the 18 messages with unique keys", () => {
    const keys = EMAIL_MESSAGES.map((m) => m.key);
    expect(keys).toHaveLength(18);
    expect(new Set(keys).size).toBe(18);
    expect(keys.filter((k) => CLIENT_KEYS.includes(k))).toEqual(CLIENT_KEYS);
    expect(keys.filter((k) => STUDIO_KEYS.includes(k))).toEqual(STUDIO_KEYS);
  });

  it.each(EMAIL_MESSAGES.map((m) => [m.key, m] as const))(
    "F-09 AC-001 %s has a recipient, a name and sample data for every placeholder",
    (key, m) => {
      expect(m.recipient).toBe(CLIENT_KEYS.includes(key) ? "client" : "studio");
      expect(m.name).not.toBe("");
      expect(m.sentWhen).not.toBe("");
      const names = m.placeholders.map((p) => p.name);
      expect(new Set(names).size).toBe(names.length);
      for (const p of m.placeholders) {
        expect(m.sample[p.name], p.name).toBeTruthy();
        expect(STUDIO_PLACEHOLDERS).not.toContain(p.name);
        if (p.kind === "link") {
          expect(m.sample[p.name]).toMatch(/^https:\/\/[^\s/]+\//);
        }
      }
      expect(Object.keys(m.sample).sort()).toEqual([...names].sort());
    },
  );

  it("F-09 AC-001 allows an attachment only for release-copy and requires the payment link", () => {
    expect(
      EMAIL_MESSAGES.filter((m) => m.attachmentAllowed).map((m) => m.key),
    ).toEqual(["release-copy"]);
    const approved = emailMessage("booking-approved");
    expect(
      approved?.placeholders.find((p) => p.name === "paymentLink"),
    ).toEqual({
      name: "paymentLink",
      required: true,
      kind: "link",
    });
  });

  it("F-22 AC-001 AC-006 review-invitation has an optional closesOn date with a sample", () => {
    const m = emailMessage("review-invitation");
    expect(m?.placeholders.find((p) => p.name === "closesOn")).toEqual({
      name: "closesOn",
      required: false,
      kind: "text",
    });
    expect(m?.sample["closesOn"]).toBeTruthy();
    expect(m?.placeholders.find((p) => p.name === "reviewLink")?.required).toBe(
      true,
    );
  });

  it("F-09 AC-001 emailMessage finds a key and answers undefined for an unknown one", () => {
    expect(emailMessage("delivery")?.key).toBe("delivery");
    expect(emailMessage("nope")).toBeUndefined();
  });

  it("F-09 AC-001 the studio-wide placeholders are the five of the settings", () => {
    expect(STUDIO_PLACEHOLDERS).toEqual([
      "studioName",
      "studioEmail",
      "studioPhone",
      "ownerFirstName",
      "siteUrl",
    ]);
  });
});
