import { describe, expect, it } from "vitest";
import {
  reviewDocumentId,
  type BookingDocument,
  type GalleryDocument,
  type ReviewDocument,
} from "@wcs/core";
import {
  createMemoryRepositories,
  hashReviewToken,
  readFormOpened,
  readPublishedReviews,
  readReviewForm,
  REVIEWS_TAG,
  signFormOpened,
} from "../src/index.js";

const SECRET = "test-secret-value";
const NOW = new Date("2026-12-20T10:00:00.000Z");
const at = NOW.toISOString();
const TOKEN = "good-token-0123456789-abcdefghijklmnop";

const booking = (status = "delivered"): BookingDocument =>
  ({
    id: "b1",
    type: "booking",
    status,
    language: "es",
    client: { name: "Ann Lee", email: "ann@x.com", phone: "1" },
    pets: [],
    createdAt: at,
    updatedAt: at,
  }) as unknown as BookingDocument;

const gallery = (closesAt: string): GalleryDocument =>
  ({
    id: "gallery-b1",
    type: "gallery",
    bookingId: "b1",
    publishedAt: "2026-12-01T10:00:00.000Z",
    closesAt,
    deleteAfter: "2028-01-01T00:00:00.000Z",
    version: 1,
  }) as unknown as GalleryDocument;

const review = (
  id: string,
  overrides: Partial<ReviewDocument> = {},
): ReviewDocument => ({
  id: reviewDocumentId(id),
  type: "review",
  bookingId: id,
  language: "es",
  invitationTokenHash: hashReviewToken(TOKEN),
  invitation: {},
  status: "invited",
  createdAt: at,
  updatedAt: at,
  version: 0,
  ...overrides,
});

const submission = (
  name: string,
  rating: number,
  submittedAt: string,
  receivedDiscountOrGift = false,
) => ({
  shownName: name,
  rating,
  text: "Great\nsession",
  disclosures: { receivedDiscountOrGift, connectedToBusiness: false },
  language: "en" as const,
  submittedAt,
});

async function setup(
  closesAt = "2027-02-12T18:00:00.000Z",
  overrides: Partial<ReviewDocument> = {},
  status = "delivered",
) {
  const repositories = createMemoryRepositories();
  await repositories.bookings.put(booking(status));
  await repositories.galleries.put(gallery(closesAt), null);
  await repositories.reviews.put(review("b1", overrides), null);
  return repositories;
}

const read = (
  repositories: Awaited<ReturnType<typeof setup>>,
  token = TOKEN,
  linkSecret = SECRET,
) => readReviewForm(token, NOW, { repositories, linkSecret });

describe("readReviewForm", () => {
  it("F-22 AC-008 opens the form in the booking's language with a signed timestamp and no client detail", async () => {
    const result = await read(await setup());
    expect(result).toMatchObject({
      ok: true,
      value: { kind: "open", language: "es" },
    });
    if (!result.ok || result.value.kind !== "open") throw new Error("not open");
    expect(readFormOpened(result.value.formOpened, SECRET)).toEqual(NOW);
    const json = JSON.stringify(result);
    for (const secret of ["ann@x.com", "Ann Lee", "b1", TOKEN])
      expect(json).not.toContain(secret);
  });

  it("F-22 AC-009 an unknown, malformed, empty or replaced token gives the same answer and creates nothing", async () => {
    const repositories = await setup(undefined, {
      invitationTokenHash: hashReviewToken("the-new-token"),
    });
    const answers = await Promise.all([
      read(repositories, "unknown-token"),
      read(repositories, ""),
      read(repositories, "x".repeat(5000)),
      read(repositories, TOKEN),
    ]);
    for (const answer of answers)
      expect(answer).toEqual({ ok: true, value: { kind: "invalid" } });
    const listed = await repositories.reviews.list();
    expect(listed.ok && listed.value).toHaveLength(1);
  });

  it("F-22 AC-010 a closed gallery shows the closed notice, a restored one shows the form", async () => {
    const closed = await setup("2026-12-19T10:00:00.000Z", {}, "closed");
    expect(await read(closed)).toEqual({
      ok: true,
      value: { kind: "closed", language: "es" },
    });
    const pastDate = await setup("2026-12-19T10:00:00.000Z");
    expect(await read(pastDate)).toMatchObject({ value: { kind: "closed" } });
    await pastDate.galleries.put(
      {
        ...gallery("2026-12-19T10:00:00.000Z"),
        reopenedUntil: "2027-01-20T10:00:00.000Z",
        version: 2,
      } as GalleryDocument,
      1,
    );
    expect(await read(pastDate)).toMatchObject({ value: { kind: "open" } });
  });

  it.each(["submitted", "published", "removed"] as const)(
    "F-22 AC-011 a %s review shows the thank-you state and no form",
    async (status) => {
      const repositories = await setup(undefined, {
        status,
        submission: submission("Ann", 5, at),
      });
      expect(await read(repositories)).toEqual({
        ok: true,
        value: { kind: "received", language: "es" },
      });
    },
  );

  it("F-22 AC-008 reports unavailable when the secret is missing or the read fails", async () => {
    const repositories = await setup();
    const previous = process.env["GALLERY_COOKIE_SECRET"];
    delete process.env["GALLERY_COOKIE_SECRET"];
    try {
      expect(await read(repositories, TOKEN, "")).toMatchObject({
        ok: false,
        error: { code: "unavailable" },
      });
    } finally {
      if (previous !== undefined)
        process.env["GALLERY_COOKIE_SECRET"] = previous;
    }
    repositories.reviews.getByTokenHash = async () => {
      throw new Error("down");
    };
    expect(await read(repositories)).toMatchObject({
      ok: false,
      error: { code: "unavailable" },
    });
  });
});

describe("form stamp", () => {
  it("F-22 AC-017 a forged or malformed stamp is refused", () => {
    const stamp = signFormOpened(NOW, SECRET);
    expect(readFormOpened(stamp, "other-secret")).toBeUndefined();
    expect(readFormOpened(`1.${stamp.split(".")[1]}`, SECRET)).toBeUndefined();
    expect(readFormOpened("garbage", SECRET)).toBeUndefined();
    expect(readFormOpened(`${stamp}.x`, SECRET)).toBeUndefined();
  });
});

describe("readPublishedReviews", () => {
  async function many() {
    const repositories = createMemoryRepositories();
    const put = (
      id: string,
      status: ReviewDocument["status"],
      t: string,
      rating = 5,
      gift = false,
    ) =>
      repositories.reviews.put(
        review(id, {
          status,
          submission: submission(`Client ${id.toUpperCase()}`, rating, t, gift),
          invitationTokenHash: hashReviewToken(`t-${id}`),
        }),
        null,
      );
    await put("b1", "published", "2026-12-01T10:00:00.000Z", 5);
    await put("b2", "published", "2026-12-10T10:00:00.000Z", 4, true);
    await put("b3", "submitted", "2026-12-11T10:00:00.000Z");
    await put("b4", "removed", "2026-12-12T10:00:00.000Z");
    await repositories.reviews.put(
      review("b5", { invitationTokenHash: hashReviewToken("t-b5") }),
      null,
    );
    return repositories;
  }

  it("F-22 AC-031 lists only published reviews, newest first, with the average and the language", async () => {
    const result = await readPublishedReviews(await many());
    expect(result.ok && result.value.count).toBe(2);
    expect(result.ok && result.value.average).toBe(4.5);
    expect(result.ok && result.value.reviews.map((r) => r.shownName)).toEqual([
      "Client B2",
      "Client B1",
    ]);
    expect(result.ok && result.value.reviews[0]).toMatchObject({
      language: "en",
      text: "Great\nsession",
      disclosures: ["discountOrGift"],
    });
  });

  it("F-22 AC-038 the result holds no email, booking id, hash or session detail", async () => {
    const json = JSON.stringify(await readPublishedReviews(await many()));
    for (const leak of [
      "b1",
      "review-",
      "t-b1",
      hashReviewToken("t-b1"),
      "invitation",
      "@",
    ])
      expect(json).not.toContain(leak);
  });

  it("F-22 AC-031 with no published review the count is zero and there is no average", async () => {
    const result = await readPublishedReviews(createMemoryRepositories());
    expect(result).toEqual({
      ok: true,
      value: { average: undefined, count: 0, reviews: [] },
    });
  });

  it("F-22 AC-037 a failed read is reported as unavailable, and the cache tag is `reviews`", async () => {
    const repositories = createMemoryRepositories();
    repositories.reviews.list = async () => {
      throw new Error("down");
    };
    expect(await readPublishedReviews(repositories)).toMatchObject({
      ok: false,
      error: { code: "unavailable" },
    });
    expect(REVIEWS_TAG).toBe("reviews");
  });
});
