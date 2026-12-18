import { describe, expect, it } from "vitest";
import {
  canResendInvitation,
  newInvitedReview,
  resendInvitation,
  reviewLinkState,
  type BookingStatus,
  type ReviewDocument,
} from "../src/index";

const now = new Date("2026-12-20T12:00:00Z");
const gallery = {
  publishedAt: new Date("2026-12-14T12:00:00Z"),
  closesAt: new Date("2027-02-13T05:59:59Z"),
  deleteAfter: new Date("2027-12-14T05:59:59Z"),
};

function invitedReview(): ReviewDocument {
  const made = newInvitedReview(
    { id: "b-1", status: "delivered" },
    "en",
    "h1",
    now,
  );
  if (!made.ok) throw new Error("refused");
  return made.value;
}

describe("F-22 review invitation", () => {
  it("F-22 AC-004 creates an invited review for a delivered booking", () => {
    const review = invitedReview();
    expect(review).toMatchObject({
      id: "review-b-1",
      bookingId: "b-1",
      status: "invited",
      language: "en",
      invitationTokenHash: "h1",
      invitation: {},
      version: 0,
    });
  });

  it.each<BookingStatus>([
    "requested",
    "awaiting_deposit",
    "declined",
    "confirmed",
    "cancelled_by_client",
    "cancelled_by_studio",
    "in_editing",
    "gallery_open",
    "closed",
    "expired",
  ])("F-22 AC-004 creates no review for a %s booking", (status) => {
    const made = newInvitedReview({ id: "b-1", status }, "en", "h1", now);
    expect(made).toEqual({
      ok: false,
      error: { code: "transition_not_allowed", path: ["status"] },
    });
  });

  it("F-22 AC-009 an unknown or replaced token is invalid", () => {
    expect(reviewLinkState(undefined, gallery, "delivered", now)).toBe(
      "invalid",
    );
  });

  it("F-22 AC-010 shows the form while the gallery is open and a notice after", () => {
    const review = invitedReview();
    expect(reviewLinkState(review, gallery, "delivered", now)).toBe("open");
    const later = new Date("2027-03-01T12:00:00Z");
    expect(reviewLinkState(review, gallery, "closed", later)).toBe("closed");
    expect(reviewLinkState(review, gallery, "delivered", later)).toBe("closed");
    expect(reviewLinkState(review, undefined, "delivered", now)).toBe("closed");
  });

  it("F-22 AC-010 a restored gallery shows the form again", () => {
    const later = new Date("2027-03-01T12:00:00Z");
    const restored = {
      ...gallery,
      reopenedUntil: new Date("2027-03-10T05:59:59Z"),
    };
    expect(reviewLinkState(invitedReview(), restored, "delivered", later)).toBe(
      "open",
    );
  });

  it.each(["submitted", "published", "removed"] as const)(
    "F-22 AC-011 a %s review shows the thanks, even when the gallery is closed",
    (status) => {
      const later = new Date("2027-03-01T12:00:00Z");
      expect(reviewLinkState({ status }, gallery, "closed", later)).toBe(
        "received",
      );
    },
  );

  it.each([
    ["invited", true],
    ["submitted", false],
    ["published", false],
    ["removed", false],
  ] as const)("F-22 AC-005 resend for a %s review is %s", (status, allowed) => {
    expect(canResendInvitation({ status }).ok).toBe(allowed);
  });

  it("F-22 AC-005 a resend replaces the token hash and clears the failure", () => {
    const failed: ReviewDocument = {
      ...invitedReview(),
      invitation: { failureCode: "not_configured" },
    };
    const later = new Date("2026-12-21T12:00:00Z");
    const resent = resendInvitation(failed, "h2", later);
    if (!resent.ok) throw new Error("refused");
    expect(resent.value.invitationTokenHash).toBe("h2");
    expect(resent.value.invitation).toEqual({});
    expect(resent.value.version).toBe(failed.version + 1);
    expect(resent.value.updatedAt).toBe(later.toISOString());
  });

  it("F-22 AC-005 refuses a resend for a submitted review", () => {
    const submitted = { ...invitedReview(), status: "submitted" as const };
    expect(resendInvitation(submitted, "h2", now)).toEqual({
      ok: false,
      error: { code: "transition_not_allowed", path: ["status"] },
    });
  });
});
