import { describe, expect, it, vi } from "vitest";
import {
  STUDIO,
  STUDIO_SETTINGS_ID,
  type BookingDocument,
  type GalleryDocument,
} from "@wcs/core";
import {
  createMemoryRepositories,
  hashReviewToken,
  sendReviewInvitation,
  type ReviewInvitationContext,
} from "../src/index.js";

const NOW = new Date("2026-12-20T10:00:00.000Z");
const at = NOW.toISOString();

const booking = (
  language: "en" | "es" = "en",
  status = "delivered",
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

async function setup(
  result: { ok: true } | { ok: false; reason: string } = { ok: true },
  language: "en" | "es" = "en",
  status = "delivered",
  siteUrl = "https://site.test",
) {
  const repositories = createMemoryRepositories();
  await repositories.bookings.put(booking(language, status));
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
    siteUrl,
    updatedAt: at,
  } as never);
  const sendEmail = vi.fn(async (input: unknown) => {
    void input;
    return result;
  });
  const context: ReviewInvitationContext = {
    repositories,
    email: { sendEmail } as never,
    now: NOW,
  };
  const saved = async () => {
    const found = await repositories.reviews.getByBooking("b1");
    return found.ok ? found.value : null;
  };
  return { sendEmail, context, saved };
}

describe("sendReviewInvitation", () => {
  it.each([
    ["en", "", "February 12, 2027"],
    ["es", "/es", "febrero de 2027"],
  ] as const)(
    "F-22 AC-001 AC-002 AC-006 sends once in %s with the link and the close date, stores only the hash",
    async (language, prefix, date) => {
      const s = await setup({ ok: true }, language);
      expect(await sendReviewInvitation("b1", s.context)).toEqual({
        result: "sent",
      });
      const input = s.sendEmail.mock.calls[0]?.[0] as {
        key: string;
        language: string;
        to: string;
        data: Record<string, string>;
      };
      expect(input.key).toBe("review-invitation");
      expect(input.language).toBe(language);
      expect(input.to).toBe("ann@x.com");
      expect(input.data["closesOn"]).toContain(date);
      const link = input.data["reviewLink"] ?? "";
      const prefixPath = `https://site.test${prefix}/review/`;
      expect(link.startsWith(prefixPath)).toBe(true);
      const token = link.slice(prefixPath.length);
      const review = await s.saved();
      expect(review).toMatchObject({
        status: "invited",
        language,
        invitation: { sentAt: at },
      });
      expect(review?.invitationTokenHash).toBe(hashReviewToken(token));
      expect(JSON.stringify(review)).not.toContain(token);
    },
  );

  it("F-22 AC-004 a booking that is not delivered gets no review and no email", async () => {
    const s = await setup({ ok: true }, "en", "gallery_open");
    expect(await sendReviewInvitation("b1", s.context)).toEqual({
      result: "skipped",
    });
    expect(s.sendEmail).not.toHaveBeenCalled();
    expect(await s.saved()).toBeNull();
  });

  it("F-22 AC-002 a second call changes nothing", async () => {
    const s = await setup();
    await sendReviewInvitation("b1", s.context);
    const before = await s.saved();
    expect(await sendReviewInvitation("b1", s.context)).toEqual({
      result: "skipped",
    });
    expect(s.sendEmail).toHaveBeenCalledTimes(1);
    expect(await s.saved()).toEqual(before);
  });

  it.each([
    ["not_configured", "not_configured"],
    ["template_unavailable", "text_missing"],
    ["template_invalid", "text_missing"],
    ["send_failed", "send_failed"],
  ] as const)(
    "F-22 AC-003 a send that fails with %s is recorded as %s and never thrown",
    async (reason, code) => {
      const s = await setup({ ok: false, reason });
      expect(await sendReviewInvitation("b1", s.context)).toEqual({
        result: "failed",
        reason: code,
      });
      const review = await s.saved();
      expect(review?.status).toBe("invited");
      expect(review?.invitation).toEqual({ failureCode: code });
    },
  );

  it("F-22 AC-003 without a site address the failure is recorded as not_configured", async () => {
    const s = await setup({ ok: true }, "en", "delivered", "");
    const previous = process.env["SITE_URL"];
    delete process.env["SITE_URL"];
    try {
      expect(await sendReviewInvitation("b1", s.context)).toEqual({
        result: "failed",
        reason: "not_configured",
      });
    } finally {
      if (previous !== undefined) process.env["SITE_URL"] = previous;
    }
    expect(s.sendEmail).not.toHaveBeenCalled();
    expect((await s.saved())?.invitation).toEqual({
      failureCode: "not_configured",
    });
  });

  it("F-22 AC-007 an email service that throws is recorded as send_failed", async () => {
    const s = await setup();
    s.sendEmail.mockRejectedValueOnce(new Error("boom"));
    expect(await sendReviewInvitation("b1", s.context)).toEqual({
      result: "failed",
      reason: "send_failed",
    });
  });
});
