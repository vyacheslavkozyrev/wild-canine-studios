import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_PRICING_SETTINGS,
  PRICING_SETTINGS_ID,
  STUDIO_SETTINGS_ID,
  normalisePassword,
  type BookingDocument,
  type GalleryDocument,
} from "@wcs/core";
import {
  createMemoryRepositories,
  deriveLinkToken,
  hashSecret,
  sendDueReminders,
  type Repositories,
} from "../src/index.js";

const NOW = new Date("2027-05-12T10:00:00.000Z");
const at = "2027-03-14T10:00:00.000Z";
const SECRET = "test-link-secret";
const CLOSES_SOON = "2027-05-18T05:59:59.000Z";
const FAR = "2027-09-18T05:59:59.000Z";
const DELETE_SOON = "2027-06-01T05:59:59.000Z";
const DELETE_FAR = "2028-05-18T05:59:59.000Z";

const booking = (
  id: string,
  status: BookingDocument["status"],
  language: "en" | "es" = "en",
): BookingDocument =>
  ({
    id,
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

const gallery = (
  id: string,
  over: Partial<GalleryDocument> = {},
): GalleryDocument => ({
  id: `gallery-${id}`,
  type: "gallery",
  bookingId: id,
  linkTokenHash: hashSecret(deriveLinkToken(id, SECRET)),
  passwordHash: hashSecret(normalisePassword("ABCD2345"), new Uint8Array(16)),
  passwordVersion: 1,
  publishedAt: at,
  closesAt: CLOSES_SOON,
  deleteAfter: DELETE_FAR,
  email: { state: "sent", sentAt: at },
  history: [{ kind: "published", by: "admin", at }],
  updatedAt: at,
  version: 1,
  ...over,
});

type Result = { ok: true } | { ok: false; reason: string };

async function setup(
  entries: {
    id: string;
    status?: BookingDocument["status"];
    language?: "en" | "es";
    gallery?: Partial<GalleryDocument>;
  }[],
  result: Result = { ok: true },
) {
  const repositories = createMemoryRepositories();
  for (const e of entries) {
    await repositories.bookings.put(
      booking(e.id, e.status ?? "gallery_open", e.language),
    );
    await repositories.galleries.put(gallery(e.id, e.gallery), null);
  }
  await repositories.pricingSettings.put({
    ...DEFAULT_PRICING_SETTINGS,
    id: PRICING_SETTINGS_ID,
    type: "pricingSettings",
    updatedAt: at,
  });
  await repositories.studioSettings.put({
    id: STUDIO_SETTINGS_ID,
    type: "studioSettings",
    siteUrl: "https://site.test",
    updatedAt: at,
  } as never);
  const sendEmail = vi.fn(async (input: unknown) => {
    void input;
    return result;
  });
  const context = {
    repositories,
    email: { sendEmail } as never,
    now: NOW,
    linkSecret: SECRET,
  };
  return { repositories, sendEmail, context };
}

const galleryOf = async (r: Repositories, id: string) => {
  const found = await r.galleries.getByBooking(id);
  return found.ok ? found.value : null;
};

describe("sendDueReminders", () => {
  it("F-21 AC-039 sends the closing reminder in the booking's language with the link, the date and the rules link, never the password", async () => {
    const s = await setup([{ id: "b1", language: "es" }]);
    const result = await sendDueReminders(s.context);
    expect(result).toMatchObject({ sent: 1, failed: 0, listed: true });
    expect(s.sendEmail).toHaveBeenCalledTimes(1);
    const input = s.sendEmail.mock.calls[0]?.[0] as {
      key: string;
      language: string;
      to: string;
      data: Record<string, string>;
    };
    expect(input.key).toBe("gallery-closing-reminder");
    expect(input.language).toBe("es");
    expect(input.to).toBe("ann@x.com");
    expect(input.data["galleryLink"]).toBe(
      `https://site.test/es/gallery/${deriveLinkToken("b1", SECRET)}`,
    );
    expect(input.data["rulesLink"]).toBe(
      "https://site.test/es/policies/gallery",
    );
    expect(input.data["closesOn"]).toContain("2027");
    expect(JSON.stringify(input.data)).not.toContain("ABCD2345");
    expect(input.data).not.toHaveProperty("password");
  });

  it("F-21 AC-039 sends the deletion reminder with the deletion date and the restoring fee from the setting", async () => {
    const s = await setup([
      {
        id: "b1",
        status: "closed",
        gallery: { closesAt: at, deleteAfter: DELETE_SOON },
      },
    ]);
    await sendDueReminders(s.context);
    const input = s.sendEmail.mock.calls[0]?.[0] as {
      key: string;
      data: Record<string, string>;
    };
    expect(input.key).toBe("gallery-deletion-reminder");
    expect(input.data["restoringFee"]).toBe("$20.00");
    expect(input.data["deletesOn"]).toContain("2027");
    expect(input.data).not.toHaveProperty("password");
  });

  it("F-21 AC-040 sends each reminder once per date across reruns and overlapping runs", async () => {
    const s = await setup([{ id: "b1" }]);
    const [a, b] = await Promise.all([
      sendDueReminders(s.context),
      sendDueReminders(s.context),
    ]);
    expect(a.sent + b.sent).toBe(1);
    await sendDueReminders(s.context);
    expect(s.sendEmail).toHaveBeenCalledTimes(1);
    const stored = await galleryOf(s.repositories, "b1");
    expect(stored?.reminders).toEqual([
      {
        kind: "closing",
        forDate: CLOSES_SOON,
        state: "sent",
        at: NOW.toISOString(),
      },
    ]);
  });

  it("F-21 AC-040 a new close date after a restore allows a new closing reminder", async () => {
    const s = await setup([
      {
        id: "b1",
        gallery: {
          reopenedUntil: "2027-05-19T05:59:59.000Z",
          reminders: [
            { kind: "closing", forDate: CLOSES_SOON, state: "sent", at },
          ],
        },
      },
    ]);
    await sendDueReminders(s.context);
    expect(s.sendEmail).toHaveBeenCalledTimes(1);
    const stored = await galleryOf(s.repositories, "b1");
    expect(stored?.reminders).toHaveLength(2);
  });

  it("F-21 AC-041 sends nothing for a reminder time already past", async () => {
    const s = await setup([
      { id: "due" },
      { id: "gone", gallery: { closesAt: "2027-05-11T05:59:59.000Z" } },
      { id: "far", gallery: { closesAt: FAR } },
      {
        id: "del",
        status: "closed",
        gallery: { closesAt: at, deleteAfter: DELETE_FAR },
      },
    ]);
    const result = await sendDueReminders(s.context);
    expect(result.sent).toBe(1);
    const calls = s.sendEmail.mock.calls.map(
      (c) => (c[0] as { key: string }).key,
    );
    expect(calls).toEqual(["gallery-closing-reminder"]);
  });

  it("F-21 AC-042 records a failed send with its code, continues, and tries it again next run", async () => {
    const s = await setup([{ id: "b1" }, { id: "b2" }], {
      ok: false,
      reason: "rejected",
    });
    const result = await sendDueReminders(s.context);
    expect(result).toMatchObject({ sent: 0, failed: 2 });
    expect([...result.failedIds].sort()).toEqual(["b1", "b2"]);
    expect(s.sendEmail).toHaveBeenCalledTimes(2);
    const stored = await galleryOf(s.repositories, "b1");
    expect(stored?.reminders).toEqual([
      {
        kind: "closing",
        forDate: CLOSES_SOON,
        state: "failed",
        reason: "send_failed",
        at: NOW.toISOString(),
      },
    ]);
    await sendDueReminders(s.context);
    expect(s.sendEmail).toHaveBeenCalledTimes(4);
    const again = await galleryOf(s.repositories, "b1");
    expect(again?.reminders).toHaveLength(1);
  });

  it("F-21 AC-042 records not_configured without the email connection", async () => {
    const s = await setup([{ id: "b1" }], {
      ok: false,
      reason: "not_configured",
    });
    await sendDueReminders(s.context);
    const stored = await galleryOf(s.repositories, "b1");
    expect(stored?.reminders?.[0]).toMatchObject({
      state: "failed",
      reason: "not_configured",
    });
  });

  it("F-21 AC-043 records text_missing when the text is not in an older database and does not block", async () => {
    const s = await setup([{ id: "b1" }, { id: "b2" }], {
      ok: false,
      reason: "template_unavailable",
    });
    const result = await sendDueReminders(s.context);
    expect(result.failed).toBe(2);
    const stored = await galleryOf(s.repositories, "b2");
    expect(stored?.reminders?.[0]).toMatchObject({
      state: "failed",
      reason: "text_missing",
    });
  });

  it("F-21 AC-044 sends nothing for an expired or cancelled booking", async () => {
    const s = await setup([
      { id: "e", status: "expired" },
      { id: "c", status: "cancelled_by_client" },
      { id: "d", status: "cancelled_by_studio" },
      { id: "p", status: "in_editing" },
    ]);
    const result = await sendDueReminders(s.context);
    expect(result.sent).toBe(0);
    expect(s.sendEmail).not.toHaveBeenCalled();
  });

  it("F-21 AC-042 logs counts and booking ids only", async () => {
    const s = await setup([{ id: "b1" }]);
    const entries: unknown[] = [];
    await sendDueReminders({ ...s.context, log: (e) => entries.push(e) });
    const text = JSON.stringify(entries);
    expect(text).toContain("b1");
    expect(text).not.toContain("ann@x.com");
    expect(text).not.toContain(deriveLinkToken("b1", SECRET));
  });
});
