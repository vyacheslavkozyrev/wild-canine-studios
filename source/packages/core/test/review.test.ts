import { describe, expect, it } from "vitest";
import type { Review, ReviewSubmission } from "../src/entities";
import {
  REVIEW_REMOVAL_REASONS,
  changeReview,
  withReferralDisclosure,
  type ReviewActor,
  type ReviewChange,
} from "../src/review";

const fail = (code: string, path?: unknown[]) => ({
  ok: false,
  error: path ? { code, path } : { code },
});
const ids = { id: "r1", bookingId: "b1", invitationTokenHash: "h1" };
const submission: ReviewSubmission = {
  shownName: "Ana",
  rating: 5,
  text: "Lovely photos",
  disclosures: { receivedDiscountOrGift: false, connectedToBusiness: false },
  language: "en",
  submittedAt: new Date("2026-10-01T15:00:00Z"),
};
const edited: ReviewSubmission = { ...submission, rating: 1, text: "Edited" };
const invited: Review = { ...ids, status: "invited" };
const submitted: Review = { ...ids, status: "submitted", submission };
const published: Review = { ...ids, status: "published", submission };
const removed: Review = {
  ...ids,
  status: "removed",
  submission,
  removalReason: "spam",
};
const noReferral = {};
const referral = { referral: { referrerId: "p1", discountPercent: 10 } };
const submit: ReviewChange = { event: "submit", submission };
const publish: ReviewChange = { event: "publish" };
const remove: ReviewChange = { event: "remove", reason: "abuse" };

describe("F-04 AC-037 review changes", () => {
  it.each<[string, Review, ReviewChange, ReviewActor, Review]>([
    ["invited → submitted", invited, submit, "client", submitted],
    ["submitted → published", submitted, publish, "photographer", published],
    [
      "submitted → removed",
      submitted,
      remove,
      "photographer",
      { ...removed, removalReason: "abuse" },
    ],
    [
      "published → removed",
      published,
      remove,
      "photographer",
      { ...removed, removalReason: "abuse" },
    ],
  ])("F-04 AC-037 allows %s", (_, review, change, actor, expected) => {
    expect(changeReview(review, change, actor, noReferral)).toEqual({
      ok: true,
      value: expected,
    });
  });

  it.each<[string, Review, ReviewChange, ReviewActor]>([
    ["submitting twice", submitted, submit, "client"],
    [
      "editing a submitted review",
      submitted,
      { event: "submit", submission: edited },
      "client",
    ],
    [
      "editing a published review",
      published,
      { event: "submit", submission: edited },
      "client",
    ],
    ["submitting a removed review", removed, submit, "client"],
    ["publishing an invited review", invited, publish, "photographer"],
    ["publishing twice", published, publish, "photographer"],
    ["publishing a removed review", removed, publish, "photographer"],
    ["removing an invited review", invited, remove, "photographer"],
    ["removing twice", removed, remove, "photographer"],
  ])("F-04 AC-037 rejects %s", (_, review, change, actor) => {
    expect(changeReview(review, change, actor, noReferral)).toEqual(
      fail("transition_not_allowed"),
    );
  });

  it.each<[string, ReviewChange, ReviewActor]>([
    ["submit", submit, "photographer"],
    ["publish", publish, "client"],
    ["remove", remove, "client"],
  ])("F-04 AC-037 rejects %s by the %s", (_, change, actor) => {
    const review = change.event === "submit" ? invited : submitted;
    expect(changeReview(review, change, actor, noReferral)).toEqual(
      fail("actor_not_allowed"),
    );
  });

  it("F-04 AC-037 publishing and removing keep the name, rating and text unchanged", () => {
    const pub = changeReview(submitted, publish, "photographer", referral);
    const rem = changeReview(published, remove, "photographer", referral);
    expect(
      pub.ok && pub.value.status !== "invited" && pub.value.submission,
    ).toBe(submission);
    expect(
      rem.ok && rem.value.status !== "invited" && rem.value.submission,
    ).toBe(submission);
  });
});

describe("F-04 AC-038 removal reasons", () => {
  it("F-04 AC-038 lists exactly the policy reasons", () => {
    expect(REVIEW_REMOVAL_REASONS).toEqual([
      "spam",
      "abuse",
      "threat",
      "private_information",
      "unrelated",
    ]);
  });

  it.each(REVIEW_REMOVAL_REASONS)("F-04 AC-038 removes for %s", (reason) => {
    expect(
      changeReview(
        published,
        { event: "remove", reason },
        "photographer",
        noReferral,
      ),
    ).toEqual({ ok: true, value: { ...removed, removalReason: reason } });
  });

  it.each([undefined, null, "", "rude", "SPAM", "Spam ", 1, {}])(
    "F-04 AC-038 rejects the reason %o",
    (reason) => {
      expect(
        changeReview(
          submitted,
          { event: "remove", reason },
          "photographer",
          noReferral,
        ),
      ).toEqual(fail("removal_reason_invalid", ["reason"]));
    },
  );
});

describe("F-04 AC-039 referral disclosure", () => {
  it.each([false, true])(
    "F-04 AC-039 a referral booking's review is marked as discounted when the form said %s",
    (said) => {
      const form = {
        ...submission,
        disclosures: {
          receivedDiscountOrGift: said,
          connectedToBusiness: true,
        },
      };
      expect(
        changeReview(
          invited,
          { event: "submit", submission: form },
          "client",
          referral,
        ),
      ).toEqual({
        ok: true,
        value: {
          ...submitted,
          submission: {
            ...form,
            disclosures: {
              receivedDiscountOrGift: true,
              connectedToBusiness: true,
            },
          },
        },
      });
    },
  );

  it.each([false, true])(
    "F-04 AC-039 without a referral the form's answer %s is kept",
    (said) => {
      const form = {
        ...submission,
        disclosures: {
          ...submission.disclosures,
          receivedDiscountOrGift: said,
        },
      };
      expect(withReferralDisclosure(form, noReferral)).toBe(form);
      expect(
        changeReview(
          invited,
          { event: "submit", submission: form },
          "client",
          noReferral,
        ),
      ).toEqual({ ok: true, value: { ...submitted, submission: form } });
    },
  );
});
