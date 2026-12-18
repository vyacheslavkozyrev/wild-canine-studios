import { describe, expect, it, vi } from "vitest";
import {
  REVIEW_MAX_SUBMITS,
  reviewDocumentId,
  type BookingDocument,
  type GalleryDocument,
  type ReviewDocument,
} from "@wcs/core";
import {
  createMemoryRepositories,
  createReviewSubmitGuard,
  hashReviewToken,
  signFormOpened,
  submitReview,
  type ReviewSubmitInput,
} from "../src/index.js";

const SECRET = "test-secret-value";
const NOW = new Date("2026-12-20T10:00:00.000Z");
const OPENED = new Date("2026-12-20T09:59:00.000Z");
const at = NOW.toISOString();
const TOKEN = "good-token-0123456789-abcdefghijklmnop";

const booking = (referral?: unknown): BookingDocument =>
  ({
    id: "b1",
    type: "booking",
    status: "delivered",
    language: "en",
    client: { name: "Ann Lee", email: "ann@x.com", phone: "1" },
    pets: [],
    ...(referral === undefined ? {} : { referral }),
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

const invited = (): ReviewDocument => ({
  id: reviewDocumentId("b1"),
  type: "review",
  bookingId: "b1",
  language: "en",
  invitationTokenHash: hashReviewToken(TOKEN),
  invitation: {},
  status: "invited",
  createdAt: at,
  updatedAt: at,
  version: 0,
});

const form = (over: Partial<ReviewSubmitInput> = {}): ReviewSubmitInput => ({
  rating: 5,
  text: "A lovely session\nwith <b>Rex</b> [x](http://a.b)",
  shownName: "Ann L.",
  disclosures: { receivedDiscountOrGift: false, connectedToBusiness: false },
  language: "en",
  adultConfirmed: true,
  formOpened: signFormOpened(OPENED, SECRET),
  website: "",
  ...over,
});

async function setup(
  options: {
    closesAt?: string;
    referral?: unknown;
    review?: ReviewDocument;
  } = {},
) {
  const repositories = createMemoryRepositories();
  await repositories.bookings.put(booking(options.referral));
  await repositories.galleries.put(
    gallery(options.closesAt ?? "2027-02-12T18:00:00.000Z"),
    null,
  );
  await repositories.reviews.put(options.review ?? invited(), null);
  const sendEmail = vi.fn(async () => ({ ok: true as const }));
  const guard = createReviewSubmitGuard(() => NOW);
  const context = {
    repositories,
    email: { sendEmail } as never,
    guard,
    now: NOW,
    linkSecret: SECRET,
    siteUrl: "https://studio.test/",
    address: "1.2.3.4",
  };
  return { repositories, sendEmail, guard, context };
}

const stored = async (s: Awaited<ReturnType<typeof setup>>) => {
  const found = await s.repositories.reviews.getByBooking("b1");
  return found.ok ? found.value : null;
};

describe("submitReview", () => {
  it("F-22 AC-013 AC-014 stores the submission unchanged and sets it submitted", async () => {
    const s = await setup();
    const result = await submitReview(TOKEN, form(), s.context);
    expect(result).toEqual({ result: "received" });
    const doc = await stored(s);
    expect(doc?.status).toBe("submitted");
    expect(doc?.version).toBe(1);
    expect(doc?.submission).toEqual({
      shownName: "Ann L.",
      rating: 5,
      text: "A lovely session\nwith <b>Rex</b> [x](http://a.b)",
      disclosures: {
        receivedDiscountOrGift: false,
        connectedToBusiness: false,
      },
      language: "en",
      submittedAt: at,
    });
  });

  it("F-22 AC-015 a booking with a referral always stores the discount disclosure", async () => {
    const s = await setup({ referral: { code: "x" } });
    await submitReview(TOKEN, form(), s.context);
    expect((await stored(s))?.submission?.disclosures).toEqual({
      receivedDiscountOrGift: true,
      connectedToBusiness: false,
    });
  });

  it("F-22 AC-015 a booking without a referral keeps what the client ticked", async () => {
    const s = await setup();
    await submitReview(
      TOKEN,
      form({
        disclosures: {
          receivedDiscountOrGift: true,
          connectedToBusiness: true,
        },
      }),
      s.context,
    );
    expect((await stored(s))?.submission?.disclosures).toEqual({
      receivedDiscountOrGift: true,
      connectedToBusiness: true,
    });
  });

  it("F-22 AC-019 sends the studio email with the name, rating and admin link", async () => {
    const s = await setup();
    await submitReview(TOKEN, form(), s.context);
    expect(s.sendEmail).toHaveBeenCalledWith({
      key: "review-submitted",
      language: "en",
      data: {
        clientName: "Ann L.",
        rating: "5",
        adminLink: "https://studio.test/admin/reviews",
      },
    });
  });

  it("F-22 AC-019 still tells the studio when no site origin is known", async () => {
    const s = await setup();
    await submitReview(TOKEN, form(), {
      ...s.context,
      siteUrl: undefined,
    });
    expect(s.sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        key: "review-submitted",
        data: expect.objectContaining({ adminLink: "/admin/reviews" }),
      }),
    );
  });

  it("F-22 AC-019 a failed or throwing send does not undo the submit", async () => {
    for (const impl of [
      async () => ({ ok: false as const, reason: "rejected" }),
      async () => {
        throw new Error("down");
      },
    ]) {
      const s = await setup();
      s.sendEmail.mockImplementation(impl as never);
      expect(await submitReview(TOKEN, form(), s.context)).toEqual({
        result: "received",
      });
      expect((await stored(s))?.status).toBe("submitted");
    }
  });

  it.each([
    ["a filled honeypot", { website: "http://spam" }],
    ["a missing stamp", { formOpened: undefined }],
    ["a forged stamp", { formOpened: "1.abc" }],
    ["a too fast submit", { formOpened: signFormOpened(NOW, SECRET) }],
    [
      "a stamp signed with another secret",
      { formOpened: signFormOpened(OPENED, "other") },
    ],
  ])(
    "F-22 AC-017 %s stores nothing and shows the thank-you result",
    async (_name, over) => {
      const s = await setup();
      const result = await submitReview(TOKEN, form(over), s.context);
      expect(result).toEqual({ result: "received" });
      expect((await stored(s))?.status).toBe("invited");
      expect(s.sendEmail).not.toHaveBeenCalled();
    },
  );

  it("F-22 AC-011 a second submit never replaces the first", async () => {
    const s = await setup();
    await submitReview(TOKEN, form(), s.context);
    const first = await stored(s);
    const again = await submitReview(
      TOKEN,
      form({ text: "Something else entirely", rating: 1 }),
      s.context,
    );
    expect(again).toEqual({ result: "received" });
    expect(await stored(s)).toEqual(first);
    expect(s.sendEmail).toHaveBeenCalledTimes(1);
  });

  it("F-22 AC-042 two simultaneous submits store exactly one review", async () => {
    const s = await setup();
    const results = await Promise.all([
      submitReview(TOKEN, form(), s.context),
      submitReview(TOKEN, form({ shownName: "Other" }), s.context),
    ]);
    expect(results).toEqual([{ result: "received" }, { result: "received" }]);
    expect((await stored(s))?.version).toBe(1);
    expect(s.sendEmail.mock.calls.length).toBeLessThanOrEqual(1);
  });

  it("F-22 AC-010 a closed gallery and an unknown token store nothing", async () => {
    const closed = await setup({ closesAt: "2026-12-19T00:00:00.000Z" });
    expect(await submitReview(TOKEN, form(), closed.context)).toEqual({
      result: "closed",
    });
    expect((await stored(closed))?.status).toBe("invited");
    const s = await setup();
    expect(await submitReview("nope", form(), s.context)).toEqual({
      result: "invalid_link",
    });
  });

  it("F-22 AC-013 an invalid form is refused with a code and stores nothing", async () => {
    const s = await setup();
    const result = await submitReview(
      TOKEN,
      form({ rating: 9, text: "short" }),
      s.context,
    );
    expect(result.result).toBe("invalid");
    expect(JSON.stringify(result)).not.toContain("short");
    expect((await stored(s))?.status).toBe("invited");
    const noAdult = await submitReview(
      TOKEN,
      form({ adultConfirmed: false }),
      s.context,
    );
    expect(noAdult.result).toBe("invalid");
  });

  it("F-22 AC-018 refuses beyond the limit, counting spam too, and stores nothing", async () => {
    const s = await setup();
    for (let i = 0; i < REVIEW_MAX_SUBMITS; i += 1) {
      await submitReview(TOKEN, form({ website: "spam" }), s.context);
    }
    const result = await submitReview(TOKEN, form(), s.context);
    expect(result).toMatchObject({ result: "too_many" });
    expect((await stored(s))?.status).toBe("invited");
  });

  it("F-22 AC-018 the address limit applies across links", async () => {
    const s = await setup();
    for (let i = 0; i < REVIEW_MAX_SUBMITS; i += 1) {
      await submitReview(`unknown-${i}`, form(), s.context);
    }
    expect(await submitReview(TOKEN, form(), s.context)).toMatchObject({
      result: "too_many",
    });
  });

  it("F-22 AC-041 a missing secret or a repository failure is unavailable", async () => {
    const s = await setup();
    vi.stubEnv("GALLERY_COOKIE_SECRET", "");
    const noSecret = await submitReview(TOKEN, form(), {
      ...s.context,
      linkSecret: undefined,
    });
    vi.unstubAllEnvs();
    expect(noSecret).toEqual({ result: "unavailable" });
    vi.spyOn(s.repositories.reviews, "getByTokenHash").mockRejectedValue(
      new Error("db"),
    );
    expect(await submitReview(TOKEN, form(), s.context)).toEqual({
      result: "unavailable",
    });
  });

  it("F-22 AC-044 no result carries the token, name or text", async () => {
    const s = await setup();
    const json = JSON.stringify([
      await submitReview(TOKEN, form({ rating: 9 }), s.context),
      await submitReview("bad", form(), s.context),
    ]);
    for (const secret of [TOKEN, "Ann L.", "lovely", "ann@x.com", "1.2.3.4"])
      expect(json).not.toContain(secret);
  });
});
