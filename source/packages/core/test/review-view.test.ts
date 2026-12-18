import { describe, expect, it } from "vitest";
import {
  adminReviewOrder,
  publishedReviews,
  reviewAverage,
  reviewDisclosureKeys,
  reviewsWaiting,
  type ReviewDocument,
} from "../src/index";

function review(
  id: string,
  status: ReviewDocument["status"],
  at: string,
  rating = 5,
  disclosures = { receivedDiscountOrGift: false, connectedToBusiness: false },
): ReviewDocument {
  const base = {
    id,
    type: "review" as const,
    bookingId: id,
    language: "en" as const,
    invitationTokenHash: "h",
    invitation: {},
    createdAt: at,
    updatedAt: at,
    version: 1,
  };
  if (status === "invited") return { ...base, status };
  const submission = {
    shownName: "A",
    rating,
    text: "Lovely photos, thanks",
    disclosures,
    language: "en" as const,
    submittedAt: at,
  };
  return status === "removed"
    ? { ...base, status, submission, removalReason: "spam" }
    : { ...base, status, submission };
}

const all = [
  review("i", "invited", "2026-12-01T00:00:00Z"),
  review("s2", "submitted", "2026-12-05T00:00:00Z"),
  review("s1", "submitted", "2026-12-03T00:00:00Z"),
  review("p1", "published", "2026-12-02T00:00:00Z", 4),
  review("p2", "published", "2026-12-06T00:00:00Z", 5),
  review("r1", "removed", "2026-12-04T00:00:00Z"),
];

describe("F-22 review read models", () => {
  it("F-22 AC-031 lists only published reviews, newest first", () => {
    expect(publishedReviews(all).map((r) => r.id)).toEqual(["p2", "p1"]);
  });

  it("F-22 AC-034 averages published ratings to one decimal", () => {
    expect(reviewAverage(all)).toBe(4.5);
    expect(
      reviewAverage([
        review("a", "published", "2026-12-01T00:00:00Z", 5),
        review("b", "published", "2026-12-01T00:00:00Z", 5),
        review("c", "published", "2026-12-01T00:00:00Z", 4),
      ]),
    ).toBe(4.7);
  });

  it("F-22 AC-033 has no average with no published review", () => {
    expect(reviewAverage([])).toBeUndefined();
    expect(reviewAverage([all[1] as ReviewDocument])).toBeUndefined();
  });

  it("F-22 AC-032 gives a key per disclosure and none for neither", () => {
    const keys = (a: boolean, b: boolean) =>
      reviewDisclosureKeys({
        disclosures: { receivedDiscountOrGift: a, connectedToBusiness: b },
      });
    expect(keys(false, false)).toEqual([]);
    expect(keys(true, false)).toEqual(["discountOrGift"]);
    expect(keys(false, true)).toEqual(["businessConnection"]);
    expect(keys(true, true)).toEqual(["discountOrGift", "businessConnection"]);
  });

  it("F-22 AC-022 orders waiting oldest first, then published, then removed", () => {
    expect(adminReviewOrder(all).map((r) => r.id)).toEqual([
      "s1",
      "s2",
      "p2",
      "p1",
      "r1",
    ]);
  });

  it("F-22 AC-028 counts the reviews waiting", () => {
    expect(reviewsWaiting(all)).toBe(2);
    expect(reviewsWaiting([])).toBe(0);
  });

  it("F-22 AC-022 orders removed newest first and breaks ties by id", () => {
    const more = [
      review("r0", "removed", "2026-12-08T00:00:00Z"),
      review("r1", "removed", "2026-12-04T00:00:00Z"),
      review("sb", "submitted", "2026-12-03T00:00:00Z"),
      review("sa", "submitted", "2026-12-03T00:00:00Z"),
    ];
    expect(adminReviewOrder(more).map((r) => r.id)).toEqual([
      "sa",
      "sb",
      "r0",
      "r1",
    ]);
  });

  it("F-22 AC-031 does not change the list it is given", () => {
    const copy = [...all];
    publishedReviews(all);
    adminReviewOrder(all);
    expect(all).toEqual(copy);
  });
});
