import { describe, expect, it, vi } from "vitest";
import {
  STUDIO,
  normalisePassword,
  STUDIO_SETTINGS_ID,
  type BookingDocument,
  type GalleryDocument,
} from "@wcs/core";
import {
  changeGalleryPassword,
  createGalleryAttemptGuard,
  createMemoryRepositories,
  deriveLinkToken,
  galleryLinkFor,
  hashSecret,
  resendAfterFailure,
  resendGalleryLink,
  verifySecret,
  type AccessChangeContext,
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
  passwordVersion: 1,
  publishedAt: at,
  closesAt: "2027-02-12T05:59:59.000Z",
  deleteAfter: "2027-12-14T05:59:59.000Z",
  email: { state: "sent", sentAt: at },
  history: [{ kind: "published", by: "admin@studio.test", at }],
  updatedAt: at,
  version: 2,
  ...over,
});

async function setup(
  options: {
    status?: BookingDocument["status"];
    gallery?: GalleryDocument | null;
    result?: { ok: true } | { ok: false; reason: string };
  } = {},
) {
  const repositories = createMemoryRepositories();
  await repositories.bookings.put(booking(options.status));
  const g = options.gallery === undefined ? gallery() : options.gallery;
  if (g !== null) await repositories.galleries.put(g, null);
  await repositories.studioSettings.put({
    ...STUDIO,
    id: STUDIO_SETTINGS_ID,
    type: "studioSettings",
    siteUrl: "https://site.test",
    updatedAt: at,
  } as never);
  const sendEmail = vi.fn(async (input: unknown) => {
    void input;
    return options.result ?? { ok: true };
  });
  let n = 0;
  const guard = createGalleryAttemptGuard(() => NOW);
  const context: AccessChangeContext = {
    repositories,
    email: { sendEmail } as never,
    now: NOW,
    by: "admin@studio.test",
    linkSecret: SECRET,
    guard,
    randomBytes: (size: number) =>
      Uint8Array.from({ length: size }, () => (n += 7)),
  };
  const stored = async () => {
    const found = await repositories.galleries.getByBooking("b1");
    return found.ok ? found.value : null;
  };
  return { repositories, sendEmail, context, guard, stored };
}

describe("resendGalleryLink", () => {
  it("F-18 AC-036 mails the link only, keeps the password and records the time", async () => {
    const s = await setup();
    const before = await s.stored();
    const result = await resendGalleryLink("b1", s.context);
    expect(result).toMatchObject({
      ok: true,
      value: { email: { state: "sent", sentAt: NOW.toISOString() } },
    });
    const sent = s.sendEmail.mock.calls[0]?.[0] as {
      key: string;
      data: Record<string, string>;
    };
    expect(sent.key).toBe("gallery-access-resent");
    expect(sent.data.galleryLink).toBe(`https://site.test/gallery/${TOKEN}`);
    expect(sent.data.closesOn).toContain("2027");
    expect(sent.data).not.toHaveProperty("password");
    const after = await s.stored();
    expect(after?.passwordHash).toBe(before?.passwordHash);
    expect(after?.passwordVersion).toBe(1);
    expect(after?.email.sentAt).toBe(NOW.toISOString());
  });

  it("F-18 AC-041 records who, what and when without any secret", async () => {
    const s = await setup();
    await resendGalleryLink("b1", s.context);
    const after = await s.stored();
    expect(after?.history.at(-1)).toEqual({
      kind: "link_resent",
      by: "admin@studio.test",
      at: NOW.toISOString(),
    });
    expect(JSON.stringify(after)).not.toContain(TOKEN);
  });

  it("F-18 AC-039 a failed email leaves the action standing with the reason", async () => {
    const s = await setup({ result: { ok: false, reason: "not_configured" } });
    const result = await resendGalleryLink("b1", s.context);
    expect(result).toMatchObject({
      ok: true,
      value: { email: { state: "failed", reason: "not_configured" } },
    });
    expect((await s.stored())?.history).toHaveLength(2);
  });
});

describe("changeGalleryPassword", () => {
  it("F-18 AC-037 makes a new password, raises the version and mails link and password", async () => {
    const s = await setup();
    const result = await changeGalleryPassword("b1", s.context);
    if (!result.ok) throw new Error("change");
    const password = result.value.password ?? "";
    expect(password).toHaveLength(8);
    const after = await s.stored();
    expect(after?.passwordVersion).toBe(2);
    const sent = s.sendEmail.mock.calls[0]?.[0] as {
      data: Record<string, string>;
    };
    expect(sent.data.password).toBe(password);
    expect(sent.data.galleryLink).toBe(`https://site.test/gallery/${TOKEN}`);
    const json = JSON.stringify(after);
    expect(json).not.toContain(password);
    expect(after?.history.at(-1)?.kind).toBe("password_changed");
  });

  it("F-18 AC-038 the old password stops and the new one works; the link's tries are cleared", async () => {
    const s = await setup();
    for (let i = 0; i < 5; i += 1) s.guard.recordWrong(TOKEN, undefined);
    expect(s.guard.check(TOKEN, undefined).allowed).toBe(false);
    const result = await changeGalleryPassword("b1", s.context);
    if (!result.ok) throw new Error("change");
    const after = await s.stored();
    expect(
      verifySecret(normalisePassword(PASSWORD), after?.passwordHash ?? ""),
    ).toBe(false);
    expect(
      verifySecret(
        normalisePassword(result.value.password ?? ""),
        after?.passwordHash ?? "",
      ),
    ).toBe(true);
    expect(s.guard.check(TOKEN, undefined).allowed).toBe(true);
  });

  it("F-18 AC-039 a failed email keeps the new password", async () => {
    const s = await setup({ result: { ok: false, reason: "send_failed" } });
    const result = await changeGalleryPassword("b1", s.context);
    expect(result).toMatchObject({
      ok: true,
      value: { email: { state: "failed", reason: "send_failed" } },
    });
    expect((await s.stored())?.passwordVersion).toBe(2);
  });
});

describe("resendAfterFailure", () => {
  it("F-18 AC-039 sends the password only while the caller holds it", async () => {
    const s = await setup({ result: { ok: true } });
    const changed = await changeGalleryPassword("b1", s.context);
    if (!changed.ok) throw new Error("change");
    const password = changed.value.password ?? "";
    s.sendEmail.mockClear();
    const again = await resendAfterFailure("b1", { ...s.context, password });
    expect(again.ok).toBe(true);
    const sent = s.sendEmail.mock.calls[0]?.[0] as {
      data: Record<string, string>;
    };
    expect(sent.data.password).toBe(password);

    s.sendEmail.mockClear();
    const lost = await resendAfterFailure("b1", s.context);
    expect(lost).toEqual({ ok: false, error: { code: "password_not_held" } });
    const wrong = await resendAfterFailure("b1", {
      ...s.context,
      password: "WRONG234",
    });
    expect(wrong).toEqual({ ok: false, error: { code: "password_not_held" } });
    expect(s.sendEmail).not.toHaveBeenCalled();
  });

  it("F-18 AC-039 after a failed link-only send, only the link goes", async () => {
    const s = await setup();
    await resendGalleryLink("b1", s.context);
    s.sendEmail.mockClear();
    const again = await resendAfterFailure("b1", s.context);
    expect(again.ok).toBe(true);
    expect((s.sendEmail.mock.calls[0]?.[0] as { key: string }).key).toBe(
      "gallery-access-resent",
    );
  });
});

describe("refusals", () => {
  it.each([
    ["no gallery", { gallery: null }, "not_published"],
    ["booking not open", { status: "in_editing" as const }, "not_published"],
    [
      "closed",
      { gallery: gallery({ closesAt: "2026-12-19T05:59:59.000Z" }) },
      "closed",
    ],
  ])("F-18 AC-040 refuses %s and sends nothing", async (_n, options, code) => {
    const s = await setup(options);
    for (const run of [
      () => resendGalleryLink("b1", s.context),
      () => changeGalleryPassword("b1", s.context),
      () => resendAfterFailure("b1", s.context),
    ]) {
      expect(await run()).toEqual({ ok: false, error: { code } });
    }
    expect(s.sendEmail).not.toHaveBeenCalled();
  });

  it("F-18 AC-040 refuses an unknown booking and a token that does not match", async () => {
    const s = await setup();
    expect(await resendGalleryLink("zz", s.context)).toEqual({
      ok: false,
      error: { code: "not_found" },
    });
    for (const run of [
      () =>
        changeGalleryPassword("b1", { ...s.context, linkSecret: "rotated" }),
      () => resendGalleryLink("b1", { ...s.context, linkSecret: "rotated" }),
      () => resendAfterFailure("b1", { ...s.context, linkSecret: "rotated" }),
    ]) {
      expect(await run()).toEqual({ ok: false, error: { code: "wrong_link" } });
    }
    expect((await s.stored())?.passwordVersion).toBe(1);
    expect(s.sendEmail).not.toHaveBeenCalled();
  });

  it("F-18 AC-040 answers not_configured without a secret", async () => {
    const s = await setup();
    vi.stubEnv("GALLERY_COOKIE_SECRET", "");
    try {
      expect(
        await resendGalleryLink("b1", { ...s.context, linkSecret: undefined }),
      ).toEqual({ ok: false, error: { code: "not_configured" } });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("F-18 AC-044 refuses a stale write without sending", async () => {
    const s = await setup();
    const real = s.repositories.galleries.put.bind(s.repositories.galleries);
    s.repositories.galleries.put = async (doc, expected) =>
      real(doc, (expected ?? 0) + 99);
    expect(await resendGalleryLink("b1", s.context)).toEqual({
      ok: false,
      error: { code: "conflict" },
    });
    expect(s.sendEmail).not.toHaveBeenCalled();
  });
});

describe("galleryLinkFor", () => {
  it("F-18 AC-035 returns the same full link every time", async () => {
    const s = await setup();
    const expected = {
      ok: true,
      value: { link: `https://site.test/gallery/${TOKEN}` },
    };
    expect(await galleryLinkFor("b1", s.context)).toEqual(expected);
    expect(await galleryLinkFor("b1", s.context)).toEqual(expected);
  });

  it("F-18 AC-035 refuses a rotated secret and an unpublished booking", async () => {
    const s = await setup();
    expect(
      await galleryLinkFor("b1", { ...s.context, linkSecret: "rotated" }),
    ).toEqual({ ok: false, error: { code: "wrong_link" } });
    const none = await setup({ gallery: null });
    expect(await galleryLinkFor("b1", none.context)).toEqual({
      ok: false,
      error: { code: "not_published" },
    });
  });
});
