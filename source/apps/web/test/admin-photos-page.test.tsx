import type {
  BookingDocument,
  GalleryDocument,
  PhotoDocument,
} from "@wcs/core";
import {
  createInMemoryPreviewQueue,
  createMemoryOriginalStore,
  createMemoryPreviewStore,
  createMemoryRepositories,
  type Repositories,
} from "@wcs/server";
import { cleanup, render, screen, within } from "@testing-library/react";
import { getServerSession } from "next-auth/next";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PhotosRoute from "../app/admin/(frame)/bookings/[id]/photos/page";
import { setPhotoStores } from "../app/api/admin/photo-endpoint";
import { currentSection } from "../admin/sections";
import { photoReasonText } from "../components/admin/photos/photo-reasons";
import { ADMIN_LOCALE, adminMessages, adminTranslator } from "../i18n/admin";
import { setContentRepositories } from "../site/content";

// The Photos page of a session at `/admin/bookings/<id>/photos` (F-17 screens
// 01, 06 to 09).

const { notFound } = vi.hoisted(() => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  notFound,
  useRouter: () => ({ refresh: vi.fn() }),
}));

const texts = adminMessages.Admin.Photos;
let repositories: Repositories;
let queue: ReturnType<typeof createInMemoryPreviewQueue>;

// Chicago noon of 2027-01-03 is 18:00 UTC.
const booking = (status: BookingDocument["status"]): BookingDocument =>
  ({
    id: "b1",
    type: "booking",
    status,
    client: { name: "Sam Ortiz", email: "s@example.com", phone: "1" },
    preferredTimes: [],
    reschedules: [],
    agreedTime: "2027-01-03T17:00:00.000Z",
    terms: {
      serviceId: "s1",
      name: { en: "Standard", es: "Estándar" },
      sessionMinutes: 45,
      photoCount: 25,
      priceCents: 1000,
      depositCents: 2000,
      extraPhotoCents: 0,
      referralDiscountPercent: 0,
      deliveryDays: 7,
    },
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  }) as unknown as BookingDocument;

const photo: PhotoDocument = {
  id: "p1",
  type: "photo",
  bookingId: "b1",
  fileName: "IMG_1.jpg",
  sizeBytes: 3,
  contentType: "image/jpeg",
  state: "processing",
  uploadedAt: "2026-12-12T00:00:00.000Z",
  updatedAt: "2026-12-12T00:00:00.000Z",
  version: 1,
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-01-02T18:00:00.000Z"));
  vi.stubEnv("ADMIN_EMAIL", "owner@example.com");
  vi.stubEnv("AUTH_SECRET", "secret-value-for-tests-only-0123456789");
  vi.stubEnv("AUTH_GOOGLE_ID", "google-client-id-value");
  vi.stubEnv("AUTH_GOOGLE_SECRET", "google-client-secret-value");
  vi.stubEnv("AUTH_URL", "https://wildcaninestudios.com");
  vi.stubEnv("NEXTAUTH_URL", undefined);
  vi.mocked(getServerSession).mockResolvedValue({
    user: { email: "owner@example.com", name: "Google Name" },
    expires: "2027-01-01",
  });
  repositories = createMemoryRepositories();
  setContentRepositories(repositories);
  queue = createInMemoryPreviewQueue();
  setPhotoStores({
    originals: createMemoryOriginalStore(),
    previews: createMemoryPreviewStore(),
    queue,
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function renderPage(id = "b1") {
  const page = await PhotosRoute({ params: Promise.resolve({ id }) });
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      {page as ReactNode}
    </NextIntlClientProvider>,
  );
}

describe("F-17 the Photos page", () => {
  it("F-17 AC-001 AC-002 AC-034 shows the booking, the due date with its badge and the empty state", async () => {
    await repositories.bookings.put(booking("confirmed"));
    await renderPage();
    expect(
      screen.getByRole("heading", { level: 1, name: "Sam Ortiz · Standard" }),
    ).toBeDefined();
    expect(screen.getByText("Confirmed")).toBeDefined();
    expect(
      screen.getByText(
        "Sun, Jan 3, 2027 · 11:00 AM · Standard, 25 photos included",
      ),
    ).toBeDefined();
    expect(screen.getByText("Sun, Jan 10, 2027 (in 8 days)")).toBeDefined();
    expect(screen.getByText("Due in 8 days")).toBeDefined();
    expect(
      screen.getByText("Service delivers within 7 days of the session"),
    ).toBeDefined();
    expect(screen.getByText(texts.empty)).toBeDefined();
    expect(screen.queryByText(texts.notSetUp.title)).toBeNull();
    expect(screen.getByRole("link", { name: texts.back })).toHaveProperty(
      "pathname",
      "/admin/sessions",
    );
  });

  it("F-17 AC-003 says overdue in words and keeps the empty state off once there are photos", async () => {
    vi.setSystemTime(new Date("2027-01-12T18:00:00.000Z"));
    await repositories.bookings.put(booking("in_editing"));
    await repositories.photos.put(photo, null);
    await renderPage();
    expect(screen.getByText("Overdue by 2 days")).toBeDefined();
    expect(screen.getByText("Sun, Jan 10, 2027 (2 days ago)")).toBeDefined();
    expect(screen.queryByText(texts.empty)).toBeNull();
  });

  it("F-17 AC-004 shows the reason and no upload for a booking that cannot take photos, with a link to the booking", async () => {
    await repositories.bookings.put(booking("awaiting_deposit"));
    await renderPage();
    expect(
      screen.getByRole("heading", { level: 1, name: "Sam Ortiz · Standard" }),
    ).toBeDefined();
    expect(screen.getByText("Awaiting deposit")).toBeDefined();
    expect(screen.getByText(texts.unavailable.title)).toBeDefined();
    expect(
      screen.getByText(texts.unavailable.reason.awaiting_deposit),
    ).toBeDefined();
    expect(
      screen.getByRole("link", { name: texts.unavailable.openBooking }),
    ).toHaveProperty("pathname", "/admin/bookings/b1");
    expect(screen.queryByText(texts.empty)).toBeNull();
  });

  it("F-17 AC-041 says the gallery is published and offers no upload", async () => {
    await repositories.bookings.put(booking("gallery_open"));
    await renderPage();
    expect(screen.getByText(texts.published.title)).toBeDefined();
    expect(screen.getByText(texts.published.text)).toBeDefined();
    expect(screen.queryByText(texts.unavailable.title)).toBeNull();
  });

  it("F-17 AC-041 shows the photos of a published gallery read-only: no upload, no Remove", async () => {
    await repositories.bookings.put(booking("gallery_open"));
    await repositories.photos.put(
      {
        id: "p1",
        type: "photo",
        bookingId: "b1",
        fileName: "IMG_4801.jpg",
        sizeBytes: 3,
        contentType: "image/jpeg",
        state: "ready",
        uploadedAt: "2027-01-03T18:00:00.000Z",
        updatedAt: "2027-01-03T18:00:00.000Z",
        version: 1,
      },
      null,
    );
    await renderPage();
    expect(screen.getByText("IMG_4801.jpg")).toBeDefined();
    expect(screen.queryByText(texts.upload.choose)).toBeNull();
    expect(screen.queryByText(texts.list.remove)).toBeNull();
    expect(screen.queryByText(texts.list.retryPreview)).toBeNull();
  });

  it("F-17 AC-047 says previews are not set up while the queue is not configured", async () => {
    await repositories.bookings.put(booking("confirmed"));
    setPhotoStores({
      originals: createMemoryOriginalStore(),
      previews: createMemoryPreviewStore(),
      queue: { ...queue, configured: false },
    });
    await renderPage();
    const notice = screen
      .getByRole("heading", { name: texts.notSetUp.title })
      .closest("section");
    expect(notice).not.toBeNull();
    expect(
      within(notice as HTMLElement).getByText(texts.notSetUp.text),
    ).toBeDefined();
  });

  it("F-17 AC-004 answers 404 for an unknown booking", async () => {
    await expect(renderPage("nope")).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("F-17 AC-006 maps every reason code to a text of the admin message file", () => {
    const t = adminTranslator();
    for (const reason of [
      "not_an_image",
      "preview_failed",
      "original_missing",
      "artwork_missing",
      "upload_incomplete",
    ] as const) {
      expect(photoReasonText(t, reason)).toBe(texts.reason[reason]);
    }
    // A published gallery (gallery_open, delivered) shows the read-only list, not this notice.
    const published = ["gallery_open", "delivered"];
    for (const status of Object.keys(adminMessages.Admin.Bookings.status)) {
      if (published.includes(status)) {
        expect(texts.unavailable.reason).not.toHaveProperty(status);
      } else {
        expect(texts.unavailable.reason).toHaveProperty(status);
      }
    }
  });

  it("F-17 AC-001 shows Photos under Sessions in the navigation", () => {
    expect(currentSection("/admin/bookings/b1/photos")).toBe("sessions");
    expect(currentSection("/admin/bookings/b1")).toBe("requests");
  });
});

const gallery = (over: Partial<GalleryDocument> = {}): GalleryDocument => ({
  id: "gallery-b1",
  type: "gallery",
  bookingId: "b1",
  linkTokenHash: "h",
  passwordHash: "p",
  passwordVersion: 1,
  publishedAt: "2026-12-14T18:00:00.000Z",
  closesAt: "2027-02-12T18:00:00.000Z",
  deleteAfter: "2027-12-14T18:00:00.000Z",
  email: { state: "sent", sentAt: "2026-12-14T18:00:00.000Z" },
  history: [],
  updatedAt: "2026-12-14T18:00:00.000Z",
  version: 1,
  ...over,
});

describe("F-21 the lifecycle on the Photos page", () => {
  it("F-21 AC-045 AC-049 shows the dates of a published gallery, read through the read function", async () => {
    await repositories.bookings.put(booking("gallery_open"));
    await repositories.galleries.put(gallery(), null);
    await renderPage();
    expect(screen.getByText(texts.lifecycle.title)).toBeDefined();
    expect(
      screen.getByText("Feb 12, 2027, end of day (Chicago)"),
    ).toBeDefined();
    expect(screen.getByText(texts.lifecycle.status.open)).toBeDefined();
  });

  it("F-21 AC-045 shows no lifecycle for a booking without a published gallery", async () => {
    await repositories.bookings.put(booking("confirmed"));
    await renderPage();
    expect(screen.queryByText(texts.lifecycle.title)).toBeNull();
  });

  it("F-21 AC-048 shows no photo and no delivery section once the photos are deleted", async () => {
    await repositories.bookings.put(booking("expired"));
    await repositories.galleries.put(
      gallery({ photosDeletedAt: "2027-12-14T18:00:00.000Z" }),
      null,
    );
    await repositories.photos.put(
      { ...photo, id: "p9", fileName: "IMG_9.jpg", state: "ready" },
      null,
    );
    await renderPage();
    expect(
      screen.getByText(
        "The originals, previews and zip were deleted on Dec 14, 2027.",
      ),
    ).toBeDefined();
    expect(screen.queryByText("IMG_9.jpg")).toBeNull();
  });
});
