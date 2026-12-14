import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_PRICING_SETTINGS,
  GALLERY_PASSWORD_ALPHABET,
  PRICING_SETTINGS_ID,
  STUDIO,
  STUDIO_SETTINGS_ID,
  type BookingDocument,
  type PhotoDocument,
} from "@wcs/core";
import {
  createMemoryRepositories,
  deriveLinkToken,
  hashSecret,
  publishBookingGallery,
  verifySecret,
  type PublishContext,
} from "../src/index.js";

const NOW = new Date("2026-12-12T10:00:00.000Z");
const at = NOW.toISOString();

const booking = (
  status: BookingDocument["status"],
  language: "en" | "es" = "en",
): BookingDocument =>
  ({
    id: "b1",
    type: "booking",
    status,
    language,
    client: { name: "Ann Lee", email: "ann@x.com", phone: "1" },
    pets: [{ name: "Rex", breed: "Beagle", age: "3" }],
    preferredTimes: [],
    reschedules: [],
    createdAt: at,
    updatedAt: at,
  }) as unknown as BookingDocument;

const photo = (
  id: string,
  state: PhotoDocument["state"] = "ready",
): PhotoDocument => ({
  id,
  type: "photo",
  bookingId: "b1",
  fileName: `${id}.jpg`,
  sizeBytes: 3,
  contentType: "image/jpeg",
  state,
  uploadedAt: at,
  updatedAt: at,
  version: 1,
});

function counter() {
  let n = 0;
  return (size: number) => Uint8Array.from({ length: size }, () => (n += 7));
}

async function setup(
  status: BookingDocument["status"] = "in_editing",
  photos: PhotoDocument[] = [photo("p1")],
  language: "en" | "es" = "en",
  result: { ok: true } | { ok: false; reason: string } = { ok: true },
) {
  const repositories = createMemoryRepositories();
  await repositories.bookings.put(booking(status, language));
  for (const p of photos) await repositories.photos.put(p, null);
  await repositories.pricingSettings.put({
    ...DEFAULT_PRICING_SETTINGS,
    id: PRICING_SETTINGS_ID,
    type: "pricingSettings",
    updatedAt: at,
  });
  await repositories.studioSettings.put({
    ...STUDIO,
    id: STUDIO_SETTINGS_ID,
    type: "studioSettings",
    siteUrl: "https://site.test",
    updatedAt: at,
  } as never);
  const sendEmail = vi.fn(async (input: unknown) => {
    void input;
    return result;
  });
  const context: PublishContext = {
    repositories,
    email: { sendEmail } as never,
    now: NOW,
    by: "admin@studio.test",
    linkSecret: "test-link-secret",
    randomBytes: counter(),
  };
  return { repositories, sendEmail, context };
}

const status = async (r: Awaited<ReturnType<typeof setup>>) => {
  const found = await r.repositories.bookings.get("b1");
  return found.ok ? found.value?.status : undefined;
};

describe("publishBookingGallery", () => {
  it("F-18 AC-004 stores hashes only, sets the dates through core and moves the booking to gallery_open", async () => {
    const s = await setup();
    const result = await publishBookingGallery("b1", s.context);
    if (!result.ok) throw new Error("publish");
    const found = await s.repositories.galleries.getByBooking("b1");
    const gallery = found.ok ? found.value : null;
    expect(gallery).toMatchObject({
      bookingId: "b1",
      publishedAt: at,
      passwordVersion: 1,
    });
    const token = result.value.link.split("/gallery/")[1] ?? "";
    expect(token).toMatch(/^[\w-]{43}$/);
    expect(token).toBe(deriveLinkToken("b1", "test-link-secret"));
    expect(gallery?.linkTokenHash).toBe(hashSecret(token));
    const json = JSON.stringify(gallery);
    expect(json).not.toContain(token);
    expect(json).not.toContain(result.value.password);
    expect(gallery?.closesAt).toBe(result.value.closesAt);
    expect(new Date(gallery?.closesAt ?? "").getTime()).toBeGreaterThan(
      NOW.getTime(),
    );
    expect(new Date(gallery?.deleteAfter ?? "").getTime()).toBeGreaterThan(
      new Date(gallery?.closesAt ?? "").getTime(),
    );
    expect(await status(s)).toBe("gallery_open");
  });

  it("F-18 AC-006 the password has 8 characters of the alphabet and comes from the injected source", async () => {
    const s = await setup();
    const result = await publishBookingGallery("b1", s.context);
    if (!result.ok) throw new Error("publish");
    expect(result.value.password).toHaveLength(8);
    for (const c of result.value.password)
      expect(GALLERY_PASSWORD_ALPHABET).toContain(c);
    const again = await setup();
    const second = await publishBookingGallery("b1", again.context);
    expect(second.ok && second.value.password).toBe(result.value.password);
  });

  it("F-18 AC-004 the stored password hash accepts the password in any case with spaces", async () => {
    const s = await setup();
    const result = await publishBookingGallery("b1", s.context);
    if (!result.ok) throw new Error("publish");
    const found = await s.repositories.galleries.getByBooking("b1");
    const hash = found.ok ? (found.value?.passwordHash ?? "") : "";
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(verifySecret(result.value.password.toUpperCase(), hash)).toBe(true);
    expect(verifySecret("WRONG123", hash)).toBe(false);
  });

  it.each(["confirmed", "requested"] as const)(
    "F-18 AC-001 a booking in %s is refused and nothing changes",
    async (state) => {
      const s = await setup(state, [photo("p1")]);
      const result = await publishBookingGallery("b1", s.context);
      expect(result).toMatchObject({
        ok: false,
        error: { code: "not_publishable", block: { reason: "not_in_editing" } },
      });
      expect(await status(s)).toBe(state);
      const found = await s.repositories.galleries.getByBooking("b1");
      expect(found.ok && found.value).toBeNull();
      expect(s.sendEmail).not.toHaveBeenCalled();
    },
  );

  it("F-18 AC-002 refuses a booking with no photo", async () => {
    const s = await setup("in_editing", []);
    expect(await publishBookingGallery("b1", s.context)).toMatchObject({
      ok: false,
      error: { code: "not_publishable", block: { reason: "no_photos" } },
    });
    expect(await status(s)).toBe("in_editing");
  });

  it("F-18 AC-002 refuses while a photo is uploading, processing or failed, and counts them", async () => {
    const s = await setup("in_editing", [
      photo("p1"),
      photo("p2", "uploading"),
      photo("p3", "processing"),
      photo("p4", "failed"),
    ]);
    const result = await publishBookingGallery("b1", s.context);
    expect(result).toMatchObject({
      ok: false,
      error: {
        code: "not_publishable",
        block: { reason: "photos_not_ready", blocking: 3 },
      },
    });
    expect(await status(s)).toBe("in_editing");
    expect(s.sendEmail).not.toHaveBeenCalled();
  });

  it("F-18 AC-005 publishing twice stores one gallery, sends one email and answers already published", async () => {
    const s = await setup();
    const first = await publishBookingGallery("b1", s.context);
    const second = await publishBookingGallery("b1", s.context);
    expect(first.ok).toBe(true);
    expect(second).toEqual({ ok: false, error: { code: "already_published" } });
    expect(s.sendEmail).toHaveBeenCalledTimes(1);
  });

  it("F-18 AC-005 two requests at once publish once", async () => {
    const s = await setup();
    const [a, b] = await Promise.all([
      publishBookingGallery("b1", s.context),
      publishBookingGallery("b1", s.context),
    ]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    expect(s.sendEmail).toHaveBeenCalledTimes(1);
  });

  it("F-18 AC-008 emails the client in the booking's language with the link, the date and the password", async () => {
    const s = await setup("in_editing", [photo("p1")], "es");
    const result = await publishBookingGallery("b1", s.context);
    if (!result.ok) throw new Error("publish");
    expect(s.sendEmail).toHaveBeenCalledTimes(1);
    const sent = s.sendEmail.mock.calls[0]?.[0] as {
      key: string;
      language: string;
      to: string;
      data: Record<string, string>;
    };
    expect(sent).toMatchObject({
      key: "gallery-published",
      language: "es",
      to: "ann@x.com",
    });
    expect(sent.data).toMatchObject({
      clientName: "Ann Lee",
      petName: "Rex",
      password: result.value.password,
      galleryLink: result.value.link,
    });
    expect(sent.data["galleryLink"]).toMatch(
      /^https:\/\/site\.test\/es\/gallery\/[\w-]{43}$/,
    );
    expect(sent.data["closesOn"]).toContain("febrero");
  });

  it("F-18 AC-008 builds the link on the environment's site address when one is set", async () => {
    const s = await setup();
    const result = await publishBookingGallery("b1", {
      ...s.context,
      siteUrl: "http://localhost:3000/",
    });
    expect(result.ok && result.value.link).toMatch(
      /^http:\/\/localhost:3000\/gallery\/[\w-]{43}$/,
    );
  });

  it("F-18 AC-008 records the email as sent", async () => {
    const s = await setup();
    await publishBookingGallery("b1", s.context);
    const found = await s.repositories.galleries.getByBooking("b1");
    expect(found.ok && found.value?.email).toEqual({
      state: "sent",
      sentAt: at,
    });
  });

  it("F-18 AC-009 a failed email leaves the gallery published with the reason and does not repeat", async () => {
    const s = await setup("in_editing", [photo("p1")], "en", {
      ok: false,
      reason: "not_configured",
    });
    const result = await publishBookingGallery("b1", s.context);
    expect(result).toMatchObject({
      ok: true,
      value: { email: { state: "failed", reason: "not_configured" } },
    });
    const found = await s.repositories.galleries.getByBooking("b1");
    expect(found.ok && found.value?.email).toEqual({
      state: "failed",
      reason: "not_configured",
    });
    expect(await status(s)).toBe("gallery_open");
    await publishBookingGallery("b1", s.context);
    expect(s.sendEmail).toHaveBeenCalledTimes(1);
  });

  it("F-18 AC-041 records who published and when, without the password or the token", async () => {
    const s = await setup();
    const result = await publishBookingGallery("b1", s.context);
    if (!result.ok) throw new Error("publish");
    const found = await s.repositories.galleries.getByBooking("b1");
    expect(found.ok && found.value?.history).toEqual([
      { kind: "published", by: "admin@studio.test", at },
    ]);
  });

  it("F-18 AC-004 a booking that does not exist is not found and nothing is stored", async () => {
    const s = await setup();
    expect(await publishBookingGallery("nope", s.context)).toEqual({
      ok: false,
      error: { code: "not_found" },
    });
  });

  it("F-18 AC-004 stores nothing when the pricing settings are missing", async () => {
    const s = await setup();
    s.repositories.pricingSettings.get = async () => ({
      ok: true,
      value: null,
    });
    expect(await publishBookingGallery("b1", s.context)).toEqual({
      ok: false,
      error: { code: "unavailable" },
    });
    expect(await status(s)).toBe("in_editing");
    expect(s.sendEmail).not.toHaveBeenCalled();
  });

  it("F-18 AC-004 puts the booking back when the gallery cannot be stored", async () => {
    const s = await setup();
    s.repositories.galleries.put = async () => ({
      ok: false,
      error: { code: "unavailable", documentType: "gallery" },
    });
    expect(await publishBookingGallery("b1", s.context)).toEqual({
      ok: false,
      error: { code: "unavailable" },
    });
    expect(await status(s)).toBe("in_editing");
    expect(s.sendEmail).not.toHaveBeenCalled();
  });

  it("F-18 AC-044 a store that throws is answered as unavailable", async () => {
    const s = await setup();
    s.repositories.bookings.get = async () => {
      throw new Error("down");
    };
    expect(await publishBookingGallery("b1", s.context)).toEqual({
      ok: false,
      error: { code: "unavailable" },
    });
  });
});

describe("publishBookingGallery link secret", () => {
  it("F-18 AC-004 publishes nothing without a secret", async () => {
    const s = await setup();
    vi.stubEnv("GALLERY_COOKIE_SECRET", "");
    try {
      const result = await publishBookingGallery("b1", {
        ...s.context,
        linkSecret: undefined,
      });
      expect(result).toEqual({ ok: false, error: { code: "not_configured" } });
    } finally {
      vi.unstubAllEnvs();
    }
    expect(await status(s)).toBe("in_editing");
    expect(s.sendEmail).not.toHaveBeenCalled();
  });
});
