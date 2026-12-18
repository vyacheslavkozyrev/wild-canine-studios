import { describe, expect, it } from "vitest";
import {
  changeReview,
  documentFromReview,
  reviewDocumentId,
  reviewFromDocument,
  validateReviewDocument,
  type ReviewDocument,
} from "../src/index";

const time = "2026-12-14T15:00:00.000Z";
const invited = {
  id: "review-b-1",
  type: "review",
  bookingId: "b-1",
  language: "es",
  invitationTokenHash: "a".repeat(64),
  invitation: {},
  status: "invited",
  createdAt: time,
  updatedAt: time,
  version: 0,
};
const submission = {
  shownName: "Ana",
  rating: 5,
  text: "Lovely photos, thank you",
  disclosures: { receivedDiscountOrGift: false, connectedToBusiness: false },
  language: "es",
  submittedAt: time,
};

function withChange(change: Record<string, unknown>) {
  return validateReviewDocument({ ...invited, ...change });
}

describe("F-22 review document", () => {
  it("F-22 AC-041 accepts an invited review and a failed invitation", () => {
    expect(validateReviewDocument(invited).ok).toBe(true);
    expect(
      withChange({ invitation: { failureCode: "not_configured" } }).ok,
    ).toBe(true);
    expect(withChange({ invitation: { sentAt: time } }).ok).toBe(true);
  });

  it("F-22 AC-041 names the document after the booking", () => {
    expect(reviewDocumentId("b-1")).toBe("review-b-1");
  });

  it.each([
    ["wrong type", { type: "gallery" }, "invalid_document_type"],
    ["missing token hash", { invitationTokenHash: undefined }, "required"],
    ["bad language", { language: "fr" }, "invalid_language"],
    ["negative version", { version: -1 }, "invalid_count"],
    ["unknown status", { status: "x" }, "invalid_input"],
    [
      "free text failure",
      { invitation: { failureCode: "No: a@b.c" } },
      "invalid_input",
    ],
    ["submitted without submission", { status: "submitted" }, "required"],
    ["invited with submission", { submission }, "invalid_input"],
    [
      "short text",
      { status: "submitted", submission: { ...submission, text: "short" } },
      "too_short",
    ],
    ["removed without reason", { status: "removed", submission }, "required"],
    [
      "reason on a published review",
      { status: "published", submission, removalReason: "spam" },
      "invalid_input",
    ],
  ])("F-22 AC-041 refuses %s", (_name, change, code) => {
    const result = withChange(change);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe(code);
  });

  it("F-22 AC-041 round-trips a change through changeReview", () => {
    const doc = validateReviewDocument(invited);
    if (!doc.ok) throw new Error("invalid");
    const changed = changeReview(
      reviewFromDocument(doc.value),
      {
        event: "submit",
        submission: {
          ...submission,
          language: "es",
          submittedAt: new Date(time),
        },
      },
      "client",
      {},
    );
    if (!changed.ok) throw new Error("refused");
    const stored: ReviewDocument = documentFromReview(
      doc.value,
      changed.value,
      new Date("2026-12-15T10:00:00.000Z"),
    );
    expect(stored.status).toBe("submitted");
    expect(stored.version).toBe(1);
    expect(stored.submission?.submittedAt).toBe(time);
    expect(validateReviewDocument(stored).ok).toBe(true);
    const removed = changeReview(
      reviewFromDocument(stored),
      { event: "remove", reason: "spam" },
      "photographer",
      {},
    );
    if (!removed.ok) throw new Error("refused");
    const after = documentFromReview(stored, removed.value, new Date(time));
    expect(after.removalReason).toBe("spam");
    expect(validateReviewDocument(after).ok).toBe(true);
  });
});
