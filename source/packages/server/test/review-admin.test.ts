import { describe, expect, it, vi } from "vitest";
import {
  reviewDocumentId,
  type BookingDocument,
  type GalleryDocument,
  type ReviewDocument,
} from "@wcs/core";
import {
  createMemoryRepositories,
  hashReviewToken,
  listReviews,
  publishReview,
  readInvitation,
  removeReview,
  resendReviewInvitation,
  reviewsWaitingCount,
} from "../src/index.js";

const NOW = new Date("2026-12-20T10:00:00.000Z");
const at = NOW.toISOString();

const booking = (id: string, status = "delivered"): BookingDocument =>
  ({
    id,
    type: "booking",
    status,
    language: "en",
    client: { name: "Ann Lee", email: "ann@x.com", phone: "1" },
    pets: [],
    createdAt: at,
    updatedAt: at,
  }) as unknown as BookingDocument;

const gallery = (bookingId: string): GalleryDocument =>
  ({
    id: `gallery-${bookingId}`,
    type: "gallery",
    bookingId,
    publishedAt: "2026-12-01T10:00:00.000Z",
    closesAt: "2027-02-12T18:00:00.000Z",
    deleteAfter: "2028-01-01T00:00:00.000Z",
    version: 1,
  }) as unknown as GalleryDocument;

const review = (
  bookingId: string,
  status: ReviewDocument["status"],
  submittedAt = "2026-12-10T10:00:00.000Z",
  extra: Partial<ReviewDocument> = {},
): ReviewDocument => ({
  id: reviewDocumentId(bookingId),
  type: "review",
  bookingId,
  language: "en",
  invitationTokenHash: hashReviewToken(`old-${bookingId}`),
  invitation: {},
  status,
  ...(status === "invited"
    ? {}
    : {
        submission: {
          shownName: "Ann L.",
          rating: 5,
          text: "A lovely session with Rex",
          disclosures: {
            receivedDiscountOrGift: true,
            connectedToBusiness: false,
          },
          language: "en" as const,
          submittedAt,
        },
      }),
  createdAt: at,
  updatedAt: at,
  version: 0,
  ...extra,
});

async function setup(reviews: ReviewDocument[], bookingStatus = "delivered") {
  const repositories = createMemoryRepositories();
  for (const r of reviews) {
    await repositories.bookings.put(booking(r.bookingId, bookingStatus));
    await repositories.galleries.put(gallery(r.bookingId), null);
    await repositories.reviews.put(r, null);
  }
  const revalidate = vi.fn();
  const sendEmail = vi.fn(async () => ({ ok: true as const }));
  return {
    repositories,
    revalidate,
    sendEmail,
    change: { repositories, now: NOW, revalidate },
    invite: {
      repositories,
      now: NOW,
      email: { sendEmail } as never,
      siteUrl: "https://studio.test",
    },
  };
}

const get = async (s: Awaited<ReturnType<typeof setup>>, id: string) => {
  const found = await s.repositories.reviews.getByBooking(id);
  return found.ok ? found.value : null;
};

describe("review admin list", () => {
  it("F-22 AC-022 orders waiting, published, removed and leaves out secrets", async () => {
    const s = await setup([
      review("b1", "published"),
      review("b2", "submitted", "2026-12-12T10:00:00.000Z"),
      review("b3", "submitted", "2026-12-11T10:00:00.000Z"),
      review("b4", "removed", undefined, { removalReason: "spam" }),
      review("b5", "invited"),
    ]);
    const listed = await listReviews(s.repositories);
    expect(listed.ok).toBe(true);
    if (!listed.ok) return;
    expect(listed.value.waiting.map((r) => r.id)).toEqual([
      reviewDocumentId("b3"),
      reviewDocumentId("b2"),
    ]);
    expect(listed.value.published).toHaveLength(1);
    expect(listed.value.removed[0]?.removalReason).toBe("spam");
    expect(listed.value.removed[0]?.removedAt).toBe(at);
    expect(listed.value.published[0]).not.toHaveProperty("removedAt");
    expect(listed.value.waiting[0]).not.toHaveProperty("removedAt");
    expect(listed.value.published[0]?.disclosures).toEqual(["discountOrGift"]);
    const json = JSON.stringify(listed.value);
    expect(json).not.toContain("ann@x.com");
    expect(json).not.toContain("invitationTokenHash");
  });

  it("F-22 AC-028 counts the reviews waiting", async () => {
    const s = await setup([
      review("b1", "submitted"),
      review("b2", "submitted"),
      review("b3", "published"),
    ]);
    expect(await reviewsWaitingCount(s.repositories)).toEqual({
      ok: true,
      value: 2,
    });
  });
});

describe("publishReview and removeReview", () => {
  it("F-22 AC-023 publishes a submitted review, keeps the submission and revalidates", async () => {
    const s = await setup([review("b1", "submitted")]);
    const before = await get(s, "b1");
    const result = await publishReview(reviewDocumentId("b1"), s.change);
    expect(result.ok).toBe(true);
    const after = await get(s, "b1");
    expect(after?.status).toBe("published");
    expect(after?.submission).toEqual(before?.submission);
    expect(s.revalidate).toHaveBeenCalledWith(["reviews"]);
  });

  it("F-22 AC-029 a repeated publish returns the state without a second change", async () => {
    const s = await setup([review("b1", "submitted")]);
    await publishReview(reviewDocumentId("b1"), s.change);
    const version = (await get(s, "b1"))?.version;
    const again = await publishReview(reviewDocumentId("b1"), s.change);
    expect(again.ok).toBe(true);
    expect((await get(s, "b1"))?.version).toBe(version);
    expect(s.revalidate).toHaveBeenCalledTimes(1);
  });

  it("F-22 AC-024 removes with a policy reason and revalidates", async () => {
    const s = await setup([review("b1", "published")]);
    const result = await removeReview(
      reviewDocumentId("b1"),
      "abuse",
      s.change,
    );
    expect(result.ok).toBe(true);
    const after = await get(s, "b1");
    expect(after?.status).toBe("removed");
    expect(after?.removalReason).toBe("abuse");
    expect(s.revalidate).toHaveBeenCalledTimes(1);
  });

  it.each([undefined, "", "dislike"])(
    "F-22 AC-024 AC-041 refuses the reason %s and stores nothing",
    async (reason) => {
      const s = await setup([review("b1", "submitted")]);
      const result = await removeReview(
        reviewDocumentId("b1"),
        reason,
        s.change,
      );
      expect(result.ok).toBe(false);
      expect((await get(s, "b1"))?.status).toBe("submitted");
      expect(s.revalidate).not.toHaveBeenCalled();
    },
  );

  it("F-22 AC-029 a repeated remove returns the state without a second change", async () => {
    const s = await setup([review("b1", "submitted")]);
    await removeReview(reviewDocumentId("b1"), "spam", s.change);
    const again = await removeReview(reviewDocumentId("b1"), "spam", s.change);
    expect(again.ok).toBe(true);
    expect(s.revalidate).toHaveBeenCalledTimes(1);
  });

  it("F-22 AC-025 AC-041 refuses publishing a removed or an invited review", async () => {
    const s = await setup([
      review("b1", "removed", undefined, { removalReason: "spam" }),
      review("b2", "invited"),
    ]);
    for (const id of ["b1", "b2"]) {
      const result = await publishReview(reviewDocumentId(id), s.change);
      expect(result).toMatchObject({
        ok: false,
        error: { code: "transition_not_allowed" },
      });
    }
    expect((await get(s, "b1"))?.status).toBe("removed");
    expect(s.revalidate).not.toHaveBeenCalled();
  });

  it("F-22 AC-025 refuses removing an invited review and answers not_found for an unknown id", async () => {
    const s = await setup([review("b2", "invited")]);
    expect(
      await removeReview(reviewDocumentId("b2"), "spam", s.change),
    ).toMatchObject({ ok: false });
    expect(await publishReview("review-none", s.change)).toMatchObject({
      ok: false,
      error: { code: "not_found" },
    });
  });
});

describe("resendReviewInvitation and readInvitation", () => {
  it("F-22 AC-005 gives an invited review a new token and sends again", async () => {
    const s = await setup([review("b1", "invited")]);
    const oldHash = (await get(s, "b1"))?.invitationTokenHash;
    const result = await resendReviewInvitation("b1", s.invite);
    expect(result).toEqual({ ok: true, value: { result: "sent" } });
    const after = await get(s, "b1");
    expect(after?.invitationTokenHash).not.toBe(oldHash);
    expect(after?.invitation.sentAt).toBe(at);
    expect(s.sendEmail).toHaveBeenCalledTimes(1);
  });

  it.each(["submitted", "published", "removed"] as const)(
    "F-22 AC-005 refuses a %s review",
    async (status) => {
      const s = await setup([
        review("b1", status, undefined, {
          ...(status === "removed" && { removalReason: "spam" as const }),
        }),
      ]);
      const result = await resendReviewInvitation("b1", s.invite);
      expect(result).toMatchObject({
        ok: false,
        error: { code: "transition_not_allowed" },
      });
      expect(s.sendEmail).not.toHaveBeenCalled();
    },
  );

  it("F-22 AC-005 creates the review for a delivered booking that has none", async () => {
    const s = await setup([]);
    await s.repositories.bookings.put(booking("b9"));
    await s.repositories.galleries.put(gallery("b9"), null);
    const result = await resendReviewInvitation("b9", s.invite);
    expect(result).toEqual({ ok: true, value: { result: "sent" } });
    expect((await get(s, "b9"))?.status).toBe("invited");
  });

  it("F-22 AC-005 refuses a booking that is not delivered and an unknown booking", async () => {
    const s = await setup([]);
    await s.repositories.bookings.put(booking("b8", "gallery_open"));
    expect(await resendReviewInvitation("b8", s.invite)).toMatchObject({
      ok: false,
    });
    expect(await resendReviewInvitation("zz", s.invite)).toMatchObject({
      ok: false,
      error: { code: "not_found" },
    });
    expect(await get(s, "b8")).toBeNull();
  });

  it("F-22 AC-005 readInvitation reports the status, the failure and whether a resend is allowed", async () => {
    const s = await setup([
      review("b1", "invited", undefined, {
        invitation: { failureCode: "send_failed" },
      }),
      review("b2", "submitted"),
    ]);
    expect(await readInvitation("b1", s.repositories)).toEqual({
      ok: true,
      value: {
        status: "invited",
        sentAt: undefined,
        failureCode: "send_failed",
        canResend: true,
      },
    });
    const done = await readInvitation("b2", s.repositories);
    expect(done.ok && done.value.canResend).toBe(false);
    const stored = await s.repositories.reviews.getByBooking("b2");
    const submittedAt = stored.ok ? stored.value?.submission?.submittedAt : "";
    expect(submittedAt).toBeTruthy();
    expect(done.ok && done.value.submittedAt).toBe(submittedAt);
    const invited = await readInvitation("b1", s.repositories);
    expect(invited.ok && invited.value.submittedAt).toBeUndefined();
    const none = await readInvitation("b3", s.repositories);
    expect(none).toEqual({
      ok: true,
      value: { status: "none", canResend: true },
    });
  });
});
