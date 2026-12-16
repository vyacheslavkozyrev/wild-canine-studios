import { describe, expect, it, vi } from "vitest";
import {
  STUDIO,
  STUDIO_SETTINGS_ID,
  type BookingDocument,
  type GalleryDocument,
  type OrderDocument,
} from "@wcs/core";
import {
  createMemoryRepositories,
  deriveLinkToken,
  sendDeliveryEmail,
  type DeliveryEmailContext,
} from "../src/index.js";
import { setup as emailSetup } from "./email-send-setup";

const NOW = new Date("2026-12-20T10:00:00.000Z");
const at = NOW.toISOString();
const SECRET = "test-link-secret";

const booking = (language: "en" | "es" = "en"): BookingDocument =>
  ({
    id: "b1",
    type: "booking",
    status: "gallery_open",
    language,
    client: { name: "Ann Lee", email: "ann@x.com", phone: "1" },
    pets: [{ name: "Rex", breed: "Beagle", age: "3" }],
    preferredTimes: [],
    reschedules: [],
    createdAt: at,
    updatedAt: at,
  }) as unknown as BookingDocument;

const order = (over: Partial<OrderDocument> = {}): OrderDocument =>
  ({
    id: "order-b1",
    type: "order",
    bookingId: "b1",
    galleryId: "gallery-b1",
    chosenPhotoIds: ["p1", "p2", "p3"],
    status: "paid",
    paidAt: at,
    delivery: { zipState: "preparing" },
    history: [],
    createdAt: at,
    updatedAt: at,
    version: 3,
    ...over,
  }) as unknown as OrderDocument;

async function setup(
  result: { ok: true } | { ok: false; reason: string } = { ok: true },
  language: "en" | "es" = "en",
  doc: OrderDocument = order(),
) {
  const repositories = createMemoryRepositories();
  await repositories.bookings.put(booking(language));
  await repositories.orders.put(doc, null);
  await repositories.galleries.put(
    {
      id: "gallery-b1",
      type: "gallery",
      bookingId: "b1",
      closesAt: "2027-02-12T18:00:00.000Z",
      version: 1,
    } as unknown as GalleryDocument,
    null,
  );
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
  const context: DeliveryEmailContext = {
    repositories,
    email: { sendEmail } as never,
    now: NOW,
    linkSecret: SECRET,
  };
  const saved = async () => {
    const found = await repositories.orders.getByBooking("b1");
    return found.ok ? found.value : null;
  };
  return { repositories, sendEmail, context, saved };
}

describe("sendDeliveryEmail", () => {
  it.each([
    ["en", "", "February 12, 2027"],
    ["es", "/es", "febrero de 2027"],
  ] as const)(
    "F-20 AC-025 AC-026 sends once in %s with the link, the close date, the count and the rules link, and records the time",
    async (language, prefix, date) => {
      const s = await setup({ ok: true }, language);
      expect(await sendDeliveryEmail("b1", s.context)).toEqual({
        result: "sent",
      });
      const input = s.sendEmail.mock.calls[0]?.[0] as {
        key: string;
        language: string;
        to: string;
        data: Record<string, string>;
      };
      expect(input.key).toBe("delivery");
      expect(input.language).toBe(language);
      expect(input.to).toBe("ann@x.com");
      expect(input.data["galleryLink"]).toBe(
        `https://site.test${prefix}/gallery/${deriveLinkToken("b1", SECRET)}`,
      );
      expect(input.data["rulesLink"]).toBe(
        `https://site.test${prefix}/policies/gallery`,
      );
      expect(input.data["photoCount"]).toBe("3");
      expect(input.data["closesOn"]).toContain(date);
      expect(Object.keys(input.data)).not.toContain("password");
      const saved = await s.saved();
      expect(saved?.delivery).toMatchObject({
        emailState: "sent",
        emailSentAt: at,
      });
    },
  );

  it("F-20 AC-027 a second call never sends a second email", async () => {
    const s = await setup();
    await sendDeliveryEmail("b1", s.context);
    expect(await sendDeliveryEmail("b1", s.context)).toEqual({
      result: "skipped",
    });
    expect(s.sendEmail).toHaveBeenCalledTimes(1);
  });

  it("F-20 AC-027 an order that is not paid sends nothing", async () => {
    const s = await setup(
      { ok: true },
      "en",
      order({ status: "voided" } as never),
    );
    expect(await sendDeliveryEmail("b1", s.context)).toEqual({
      result: "skipped",
    });
    expect(s.sendEmail).not.toHaveBeenCalled();
  });

  it.each([
    ["not_configured", "not_configured"],
    ["template_unavailable", "text_missing"],
    ["template_invalid", "text_missing"],
    ["unavailable", "send_failed"],
    ["rejected", "send_failed"],
  ] as const)(
    "F-20 AC-028 AC-030 a send failure %s is recorded as %s, keeps the order paid and a retry sends it",
    async (reason, code) => {
      const s = await setup({ ok: false, reason });
      expect(await sendDeliveryEmail("b1", s.context)).toEqual({
        result: "failed",
        reason: code,
      });
      const saved = await s.saved();
      expect(saved?.status).toBe("paid");
      expect(saved?.delivery).toMatchObject({
        emailState: "failed",
        emailReason: code,
      });
      s.sendEmail.mockResolvedValueOnce({ ok: true });
      expect(await sendDeliveryEmail("b1", s.context)).toEqual({
        result: "sent",
      });
      expect((await s.saved())?.delivery?.emailState).toBe("sent");
    },
  );

  it("F-20 AC-028 a missing link secret is recorded as not_configured and nothing is sent", async () => {
    const s = await setup();
    const previous = process.env["GALLERY_COOKIE_SECRET"];
    delete process.env["GALLERY_COOKIE_SECRET"];
    try {
      const result = await sendDeliveryEmail("b1", {
        ...s.context,
        linkSecret: undefined,
      });
      expect(result).toEqual({ result: "failed", reason: "not_configured" });
    } finally {
      if (previous !== undefined)
        process.env["GALLERY_COOKIE_SECRET"] = previous;
    }
    expect(s.sendEmail).not.toHaveBeenCalled();
  });

  it("F-20 AC-028 a thrown error is answered as a failure, never thrown", async () => {
    const s = await setup();
    s.sendEmail.mockRejectedValueOnce(new Error("boom"));
    expect(await sendDeliveryEmail("b1", s.context)).toEqual({
      result: "failed",
      reason: "send_failed",
    });
  });
});

describe("the seeded delivery text", () => {
  it.each([
    ["en", "Hello Ann Lee,", "back up your photos in at least two places"],
    ["es", "Hola Ann Lee:", "guarde una copia de sus fotos en al menos dos"],
  ] as const)(
    "F-20 AC-025 AC-026 AC-030 renders in %s with the link, the date, the count, the advice and no password",
    async (language, greeting, advice) => {
      const { service, sender } = await emailSetup();
      const data = {
        clientName: "Ann Lee",
        petName: "Rex",
        galleryLink: "https://site.test/gallery/tok",
        photoCount: "25",
        closesOn: "February 12, 2027",
        rulesLink: "https://site.test/policies/gallery",
      };
      const result = await service.sendEmail({
        key: "delivery",
        language,
        to: "ann@x.com",
        data,
      });
      expect(result.ok).toBe(true);
      const text = sender.sent[0]?.text ?? "";
      expect(text).toContain(greeting);
      expect(text).toContain(advice);
      for (const value of Object.values(data).slice(2)) {
        expect(text).toContain(value);
      }
      expect(text).not.toMatch(/[{}]/);
    },
  );
});
