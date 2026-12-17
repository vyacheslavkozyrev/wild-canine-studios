import { describe, expect, it } from "vitest";
import { galleryDocumentId, validateGalleryDocument } from "../src/index";

const time = "2026-12-14T15:00:00.000Z";
const gallery = {
  id: "gallery-b-1",
  type: "gallery",
  bookingId: "b-1",
  linkTokenHash: "a".repeat(64),
  passwordHash: "salt:" + "b".repeat(64),
  passwordVersion: 1,
  publishedAt: time,
  closesAt: "2027-02-13T05:59:59.999Z",
  deleteAfter: "2027-12-14T05:59:59.999Z",
  email: { state: "sent", sentAt: time },
  history: [{ kind: "published", by: "admin", at: time }],
  updatedAt: time,
  version: 1,
};

function withChange(change: Record<string, unknown>) {
  return validateGalleryDocument({ ...gallery, ...change });
}

describe("F-18 gallery document", () => {
  it("F-18 AC-004 accepts a stored gallery with hashes and history", () => {
    expect(validateGalleryDocument(gallery).ok).toBe(true);
  });

  it("F-18 AC-004 names the document after the booking", () => {
    expect(galleryDocumentId("b-1")).toBe("gallery-b-1");
  });

  it.each([
    ["wrong type", { type: "photo" }, "invalid_document_type"],
    ["missing link hash", { linkTokenHash: undefined }, "required"],
    ["blank password hash", { passwordHash: "  " }, "required"],
    ["negative version", { passwordVersion: -1 }, "invalid_count"],
    ["bad close date", { closesAt: "tomorrow" }, "invalid_time"],
    [
      "unknown history kind",
      { history: [{ kind: "x", by: "a", at: time }] },
      "invalid_input",
    ],
    ["failed email without reason", { email: { state: "failed" } }, "required"],
    ["sent email without time", { email: { state: "sent" } }, "required"],
    [
      "free text reason",
      { email: { state: "failed", reason: "Bad: a@b.c" } },
      "invalid_input",
    ],
  ])("F-18 AC-004 refuses %s", (_name, change, code) => {
    const result = withChange(change);
    expect(!result.ok && result.error.code).toBe(code);
  });

  it("F-18 AC-004 accepts a failed email with a reason code", () => {
    expect(
      withChange({ email: { state: "failed", reason: "not_configured" } }).ok,
    ).toBe(true);
  });

  it("F-18 AC-041 drops no secret into history: entries hold kind, actor and time only", () => {
    const result = withChange({
      history: [
        {
          kind: "password_changed",
          by: "admin",
          at: time,
          password: "ABCD2345",
        },
      ],
    });
    expect(
      result.ok && Object.keys(result.value.history[0] ?? {}).sort(),
    ).toEqual(["at", "by", "kind"]);
  });
});

describe("F-21 gallery document additions", () => {
  const reminder = {
    kind: "closing",
    forDate: "2027-02-13T05:59:59.999Z",
    state: "sent",
    at: time,
  };

  it("F-21 AC-022 accepts an old document without the new fields", () => {
    expect(validateGalleryDocument(gallery).ok).toBe(true);
  });

  it("F-21 AC-022 accepts the closing, restoring and retention fields", () => {
    const result = withChange({
      reopenedUntil: "2027-03-01T05:59:59.999Z",
      closedAt: "2027-02-14T06:00:00.000Z",
      photosDeletedAt: "2027-12-15T06:00:00.000Z",
      restoring: { checkoutSessionId: "cs_1", expiresAt: time },
      reminders: [
        reminder,
        {
          ...reminder,
          kind: "deletion",
          state: "failed",
          reason: "not_configured",
        },
      ],
      history: [
        { kind: "closed", by: "system", at: time },
        { kind: "restored", by: "system", at: time, paymentId: "pay-1" },
        { kind: "photos_deleted", by: "system", at: time },
      ],
    });
    expect(result.ok).toBe(true);
  });

  it.each([
    [{ reopenedUntil: "soon" }, ["reopenedUntil"]],
    [{ closedAt: 5 }, ["closedAt"]],
    [
      { restoring: { checkoutSessionId: " ", expiresAt: time } },
      ["restoring", "checkoutSessionId"],
    ],
    [
      { reminders: [{ ...reminder, kind: "weekly" }] },
      ["reminders", 0, "kind"],
    ],
    [
      { reminders: [{ ...reminder, state: "failed" }] },
      ["reminders", 0, "reason"],
    ],
    [
      { reminders: [{ ...reminder, reason: "Free text" }] },
      ["reminders", 0, "reason"],
    ],
    [
      { history: [{ kind: "deleted", by: "system", at: time }] },
      ["history", 0, "kind"],
    ],
  ])("F-21 AC-022 rejects %j", (change, path) => {
    const result = withChange(change);
    expect(!result.ok && result.error.path).toEqual(path);
  });

  it("F-21 AC-029 a restored entry holds the time and the payment id only", () => {
    const result = withChange({
      history: [
        {
          kind: "restored",
          by: "system",
          at: time,
          paymentId: "pay-1",
          email: "a@b.c",
        },
      ],
    });
    expect(
      result.ok && Object.keys(result.value.history[0] ?? {}).sort(),
    ).toEqual(["at", "by", "kind", "paymentId"]);
  });
});
