import { describe, expect, it } from "vitest";
import { validateReviewSubmission } from "../../src/schemas/review-submission";

const now = new Date("2026-12-03T12:00:00Z");
const disclosures = {
  receivedDiscountOrGift: false,
  connectedToBusiness: true,
};
const form = {
  rating: 5,
  text: "  Lovely photos of our dog.  ",
  shownName: " Ann L. ",
  disclosures,
  adultConfirmed: true,
};

describe("F-04 review submission schema", () => {
  it("F-04 AC-044 accepts a review, trims it and stamps the time", () => {
    expect(validateReviewSubmission(form, now)).toEqual({
      ok: true,
      value: {
        rating: 5,
        text: "Lovely photos of our dog.",
        shownName: "Ann L.",
        disclosures,
        submittedAt: now,
      },
    });
  });

  it("F-04 AC-044 accepts the limits: rating 1, 2000 and 60 characters", () => {
    const edge = {
      ...form,
      rating: 1,
      text: "x".repeat(2000),
      shownName: "x".repeat(60),
    };
    expect(validateReviewSubmission(edge, now).ok).toBe(true);
  });

  it.each([
    [{ rating: 0 }, ["rating"], "invalid_rating"],
    [{ rating: 6 }, ["rating"], "invalid_rating"],
    [{ rating: 4.5 }, ["rating"], "invalid_rating"],
    [{ rating: "5" }, ["rating"], "invalid_rating"],
    [{ text: "   " }, ["text"], "required"],
    [{ text: "x".repeat(2001) }, ["text"], "too_long"],
    [{ shownName: "" }, ["shownName"], "required"],
    [{ shownName: "x".repeat(61) }, ["shownName"], "too_long"],
    [{ disclosures: undefined }, ["disclosures"], "required"],
    [
      { disclosures: { connectedToBusiness: false } },
      ["disclosures", "receivedDiscountOrGift"],
      "required",
    ],
    [{ adultConfirmed: false }, ["adultConfirmed"], "age_not_confirmed"],
  ] as const)("F-04 AC-044 %j fails at %j: %s", (change, path, code) => {
    expect(validateReviewSubmission({ ...form, ...change }, now)).toEqual({
      ok: false,
      error: { code, path },
    });
  });
});
