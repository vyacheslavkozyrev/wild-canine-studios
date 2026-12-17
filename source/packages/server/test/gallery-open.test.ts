import { describe, expect, it } from "vitest";
import {
  DEFAULT_PRICING_SETTINGS,
  PRICING_SETTINGS_ID,
  normalisePassword,
  type BookingDocument,
  type GalleryDocument,
} from "@wcs/core";
import {
  createGalleryAttemptGuard,
  createMemoryRepositories,
  deriveLinkToken,
  hashSecret,
  openGallery,
  readUnlock,
  type OpenGalleryContext,
} from "../src/index.js";

const NOW = new Date("2026-12-20T10:00:00.000Z");
const at = "2026-12-14T10:00:00.000Z";
const SECRET = "test-link-secret";
const TOKEN = deriveLinkToken("b1", SECRET);
const PASSWORD = "ABCD2345";

const booking = (
  status: BookingDocument["status"] = "gallery_open",
): BookingDocument =>
  ({
    id: "b1",
    type: "booking",
    status,
    language: "en",
    client: { name: "Ann Lee", email: "ann@x.com", phone: "1" },
    pets: [{ name: "Rex", breed: "Beagle", age: "3" }],
    preferredTimes: [],
    reschedules: [],
    createdAt: at,
    updatedAt: at,
  }) as unknown as BookingDocument;

const gallery = (over: Partial<GalleryDocument> = {}): GalleryDocument => ({
  id: "gallery-b1",
  type: "gallery",
  bookingId: "b1",
  linkTokenHash: hashSecret(TOKEN),
  passwordHash: hashSecret(normalisePassword(PASSWORD), new Uint8Array(16)),
  passwordVersion: 3,
  publishedAt: at,
  closesAt: "2027-02-12T05:59:59.000Z",
  deleteAfter: "2027-12-14T05:59:59.000Z",
  email: { state: "sent", sentAt: at },
  history: [],
  updatedAt: at,
  version: 1,
  ...over,
});

async function setup(
  options: {
    status?: BookingDocument["status"];
    gallery?: Partial<GalleryDocument>;
  } = {},
) {
  const repositories = createMemoryRepositories();
  await repositories.bookings.put(booking(options.status));
  await repositories.galleries.put(gallery(options.gallery), null);
  await repositories.pricingSettings.put({
    ...DEFAULT_PRICING_SETTINGS,
    id: PRICING_SETTINGS_ID,
    type: "pricingSettings",
    updatedAt: at,
  });
  const guard = createGalleryAttemptGuard(() => NOW);
  const context: OpenGalleryContext = {
    repositories,
    guard,
    now: NOW,
    address: "1.1.1.1",
    linkSecret: SECRET,
  };
  return { context, guard };
}

describe("F-18 openGallery", () => {
  it("F-18 AC-013 opens with the right password in any case and sets the cookie", async () => {
    const { context } = await setup();
    const result = await openGallery(TOKEN, "  abcd2345 ", context);
    expect(result.kind).toBe("opened");
    if (result.kind !== "opened") return;
    expect(result.cookies.map((cookie) => cookie.path)).toEqual([
      "/gallery",
      "/es/gallery",
      "/api/gallery",
    ]);
    expect(result.cookies.every((cookie) => cookie.httpOnly)).toBe(true);
    expect(
      readUnlock(
        result.cookies[0]?.value,
        SECRET,
        { bookingId: "b1", passwordVersion: 3 },
        NOW,
      ),
    ).toBe(true);
  });

  it("F-18 AC-013 a wrong password answers with the tries left", async () => {
    const { context } = await setup();
    expect(await openGallery(TOKEN, "WRONG111", context)).toEqual({
      kind: "wrong_password",
      triesLeft: 4,
    });
    expect(await openGallery(TOKEN, "WRONG222", context)).toEqual({
      kind: "wrong_password",
      triesLeft: 3,
    });
  });

  it("F-18 AC-012 an unknown token answers unknown_link, the same for every token", async () => {
    const { context } = await setup();
    const a = await openGallery("nope", PASSWORD, context);
    const b = await openGallery("other-token", PASSWORD, context);
    expect(a).toEqual({ kind: "unknown_link" });
    expect(b).toEqual(a);
  });

  it("F-18 AC-019 the sixth try is refused even with the right password", async () => {
    const { context } = await setup();
    for (let i = 0; i < 5; i += 1)
      await openGallery(TOKEN, "WRONG111", context);
    const refused = await openGallery(TOKEN, PASSWORD, context);
    expect(refused.kind).toBe("refused");
    if (refused.kind === "refused")
      expect(refused.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("F-18 AC-023 unknown and known links are refused the same way", async () => {
    const { context } = await setup();
    for (let i = 0; i < 5; i += 1) {
      await openGallery("unknown-token", "X", context);
      await openGallery(TOKEN, "WRONG111", context);
    }
    const unknown = await openGallery("unknown-token", PASSWORD, context);
    const known = await openGallery(TOKEN, PASSWORD, context);
    expect(unknown.kind).toBe("refused");
    expect(known).toEqual(unknown);
  });

  it("F-18 AC-019 a correct password clears the link's wrong tries", async () => {
    const { context } = await setup();
    await openGallery(TOKEN, "WRONG111", context);
    await openGallery(TOKEN, PASSWORD, context);
    expect(await openGallery(TOKEN, "WRONG111", context)).toEqual({
      kind: "wrong_password",
      triesLeft: 4,
    });
  });

  it("F-18 AC-019 an address of 'unknown' limits the link only", async () => {
    const { context } = await setup();
    const anon = { ...context, address: "unknown" };
    for (let i = 0; i < 5; i += 1) await openGallery("t" + i, "X", anon);
    // Five unknown links from the same 'unknown' address are not locked together.
    expect((await openGallery(TOKEN, PASSWORD, anon)).kind).toBe("opened");
  });

  it("F-18 AC-016 a gallery past its close date gives the closed notice, with no password check", async () => {
    const { context, guard } = await setup({
      gallery: { closesAt: "2026-12-19T10:00:00.000Z" },
    });
    expect(await openGallery(TOKEN, PASSWORD, context)).toMatchObject({
      kind: "closed",
      language: "en",
      closesAt: "2026-12-19T10:00:00.000Z",
    });
    expect(guard.triesLeft(TOKEN)).toBe(5);
  });

  it("F-18 AC-016 a closed booking gives the closed notice", async () => {
    const { context } = await setup({ status: "closed" });
    expect((await openGallery(TOKEN, PASSWORD, context)).kind).toBe("closed");
  });

  it("F-18 AC-013 a reopened gallery sets the cookie until reopenedUntil", async () => {
    const { context } = await setup({
      gallery: {
        closesAt: "2026-12-19T10:00:00.000Z",
        reopenedUntil: "2026-12-20T12:00:00.000Z",
      } as never,
    });
    const result = await openGallery(TOKEN, PASSWORD, context);
    expect(result.kind).toBe("opened");
    if (result.kind === "opened")
      expect(result.cookies[1]?.expires.toISOString()).toBe(
        "2026-12-20T12:00:00.000Z",
      );
  });

  it("F-18 AC-014 no result carries the token, the password or a hash", async () => {
    const { context } = await setup();
    const results = [
      await openGallery("nope", PASSWORD, context),
      await openGallery(TOKEN, "WRONG111", context),
      await openGallery(TOKEN, PASSWORD, context),
    ];
    const text = JSON.stringify(results);
    for (const secret of [TOKEN, PASSWORD, hashSecret(TOKEN), "WRONG111"])
      expect(text).not.toContain(secret);
  });

  it("F-18 AC-012 without the secret nothing opens", async () => {
    const { context } = await setup();
    const saved = process.env["GALLERY_COOKIE_SECRET"];
    delete process.env["GALLERY_COOKIE_SECRET"];
    try {
      expect(
        await openGallery(TOKEN, PASSWORD, { ...context, linkSecret: "" }),
      ).toEqual({ kind: "unavailable" });
    } finally {
      if (saved !== undefined) process.env["GALLERY_COOKIE_SECRET"] = saved;
    }
  });
});

describe("F-21 closed page data from openGallery", () => {
  const closedGallery = { closesAt: "2026-12-19T10:00:00.000Z" };
  const configured = { configured: true } as const;

  it("F-21 AC-008 a closed link answers closed with no password check, no photo and no link", async () => {
    const { context, guard } = await setup({
      status: "closed",
      gallery: closedGallery,
    });
    const result = await openGallery(TOKEN, "", {
      ...context,
      gateway: configured,
    });
    expect(result.kind).toBe("closed");
    expect(guard.triesLeft(TOKEN)).toBe(5);
    const text = JSON.stringify(result);
    for (const word of ["previewUrl", "download", "cookies", "photoIds", TOKEN])
      expect(text).not.toContain(word);
  });

  it("F-21 AC-009 while the photos are stored the offer carries the fee and days of the setting", async () => {
    const { context } = await setup({
      status: "closed",
      gallery: closedGallery,
    });
    const result = await openGallery(TOKEN, PASSWORD, {
      ...context,
      gateway: configured,
    });
    expect(result).toMatchObject({
      kind: "closed",
      restoring: {
        photosStored: true,
        feeCents: DEFAULT_PRICING_SETTINGS.restoringFeeCents,
        reopenDays: DEFAULT_PRICING_SETTINGS.reopenDays,
        storedUntilOn: expect.stringContaining("2027"),
        canPay: true,
      },
    });
  });

  it("F-21 AC-009 the fee follows the setting, not a literal", async () => {
    const { context } = await setup({
      status: "closed",
      gallery: closedGallery,
    });
    await context.repositories.pricingSettings.put({
      ...DEFAULT_PRICING_SETTINGS,
      id: PRICING_SETTINGS_ID,
      type: "pricingSettings",
      restoringFeeCents: 3500,
      reopenDays: 7,
      updatedAt: at,
    });
    const result = await openGallery(TOKEN, PASSWORD, context);
    expect(result).toMatchObject({
      restoring: { feeCents: 3500, reopenDays: 7, canPay: false },
    });
  });

  it("F-21 AC-015 Pay is not offered before the job closes the booking", async () => {
    const { context } = await setup({ gallery: closedGallery });
    const result = await openGallery(TOKEN, PASSWORD, {
      ...context,
      gateway: configured,
    });
    expect(result).toMatchObject({ restoring: { canPay: false } });
  });

  it("F-21 AC-010 past deleteAfter or purged: no fee, no Pay", async () => {
    for (const over of [
      { ...closedGallery, deleteAfter: "2026-12-19T12:00:00.000Z" },
      { ...closedGallery, photosDeletedAt: "2026-12-19T12:00:00.000Z" },
    ]) {
      const { context } = await setup({ status: "closed", gallery: over });
      const result = await openGallery(TOKEN, PASSWORD, {
        ...context,
        gateway: configured,
      });
      expect(result).toMatchObject({
        kind: "closed",
        restoring: { photosStored: false },
      });
      expect(JSON.stringify(result)).not.toContain("feeCents");
    }
  });

  it("F-21 AC-010 an expired booking has no stored photos", async () => {
    const { context } = await setup({
      status: "expired",
      gallery: closedGallery,
    });
    expect(await openGallery(TOKEN, PASSWORD, context)).toMatchObject({
      restoring: { photosStored: false },
    });
  });

  it("F-21 AC-012 an unknown token says nothing of closing or restoring", async () => {
    const { context } = await setup({
      status: "closed",
      gallery: closedGallery,
    });
    expect(await openGallery("nope", PASSWORD, context)).toEqual({
      kind: "unknown_link",
    });
  });
});
