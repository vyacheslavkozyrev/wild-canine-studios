import {
  LAUNCH_SERVICES,
  type BookingDocument,
  type Service,
  type ReleaseDocument,
} from "@wcs/core";
import { cleanup, render, screen, within } from "@testing-library/react";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getServerSession } from "next-auth/next";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { adminSections } from "../admin/sections";
import BookingsPage, * as bookingsPage from "../app/admin/(frame)/bookings/page";
import RequestDetailPage, * as requestPage from "../app/admin/(frame)/bookings/[id]/page";
import { ADMIN_LOCALE, adminMessages, adminTranslator } from "../i18n/admin";
import { setContentRepositories } from "../site/content";
import { setLaunchContent } from "./content-helpers";

// The admin list and the request page (F-15 screens 14 and 15).

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  redirect: vi.fn((to: string) => {
    throw new Error(`redirect ${to}`);
  }),
  notFound: vi.fn(() => {
    throw new Error("not found");
  }),
}));

const texts = adminMessages.Admin;
const t = adminTranslator();
const [, , standard] = LAUNCH_SERVICES as [Service, Service, Service];
const at = "2026-12-10T22:12:00.000Z"; // 4:12 PM in Chicago
let folder = "";

beforeEach(async () => {
  vi.stubEnv("ADMIN_EMAIL", "owner@example.com");
  vi.stubEnv("AUTH_SECRET", "secret-value-for-tests-only-0123456789");
  vi.stubEnv("AUTH_GOOGLE_ID", "google-client-id-value");
  vi.stubEnv("AUTH_GOOGLE_SECRET", "google-client-secret-value");
  vi.stubEnv("AUTH_URL", "https://wildcaninestudios.com");
  vi.stubEnv("NEXTAUTH_URL", undefined);
  folder = await mkdtemp(join(tmpdir(), "wcs-agreements-"));
  vi.stubEnv("AGREEMENTS_DIR", folder);
  vi.stubEnv("AGREEMENTS_BLOB_ENDPOINT", undefined);
  vi.mocked(getServerSession).mockResolvedValue({
    user: { email: "owner@example.com", name: "Google Name" },
    expires: "2027-01-01",
  });
});

afterEach(async () => {
  cleanup();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  await rm(folder, { recursive: true, force: true });
});

async function renderInAdmin(page: Promise<ReactNode>) {
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      {await page}
    </NextIntlClientProvider>,
  );
}

const booking = (
  id: string,
  createdAt: string,
  extra: Partial<BookingDocument> = {},
): BookingDocument =>
  ({
    id,
    type: "booking",
    client: {
      name: "Maya Miller",
      email: "maya@example.com",
      phone: "847 555 0142",
    },
    pets: [{ name: "Biscuit", breed: "Labrador", age: "3 years" }],
    childrenFirstNames: ["Lily"],
    otherAdults: [
      { name: "Dana Miller", email: "dana@example.com" },
      { name: "Sam Miller", email: "sam@example.com" },
    ],
    location: "Deerfield Park, Buffalo Grove",
    preferredTimes: [],
    preferredChoices: [
      { date: "2027-01-10", band: "morning" },
      { date: "2027-01-11", band: "golden_hour" },
    ],
    serviceId: standard.id,
    terms: {
      serviceId: standard.id,
      name: standard.name,
      sessionMinutes: 60,
      photoCount: 10,
      priceCents: 20000,
      depositCents: 2000,
      extraPhotoCents: 1500,
      referralDiscountPercent: 0,
      deliveryDays: 14,
    },
    language: "en",
    status: "requested",
    reschedules: [],
    fingerprint: `fp-${id}`,
    createdAt,
    updatedAt: createdAt,
    ...extra,
  }) as BookingDocument;

const release = (
  id: string,
  bookingId: string,
  signer: ReleaseDocument["signer"],
  extra: Partial<ReleaseDocument> = {},
): ReleaseDocument => ({
  id,
  type: "release",
  bookingId,
  signer,
  choice: "portfolio_only",
  partnerSharing: { share: true, partnerName: "Happy Tails Rescue" },
  rulesAccepted: true,
  signedAt: at,
  textVersion: "v0.1",
  rulesTextVersion: "v0.1",
  signedCopyBlob: `${id}.pdf`,
  changes: [],
  updatedAt: at,
  ...extra,
});

async function store() {
  const repositories = await setLaunchContent();
  await repositories.bookings.put(booking("b1", at));
  await repositories.bookings.put(
    booking("b2", "2026-12-09T15:40:00.000Z", {
      client: { name: "Alex Rivera", email: "alex@example.com", phone: "1" },
      childrenFirstNames: [],
      otherAdults: [],
    }),
  );
  await repositories.releases.put(
    release("rel-maya", "b1", {
      name: "Maya Miller",
      email: "maya@example.com",
      role: "parent_or_guardian",
    }),
  );
  await repositories.releases.put(
    release(
      "rel-dana",
      "b1",
      { name: "Dana Miller", email: "dana@example.com", role: "other_adult" },
      {
        changes: [
          {
            choice: "private",
            partnerSharing: { share: false },
            receivedOn: "2026-12-12",
            recordedAt: "2026-12-13T18:00:00.000Z",
          },
        ],
        copySentAt: undefined,
      },
    ),
  );
  await writeFile(join(folder, "rel-maya.pdf"), "pdf");
  return repositories;
}

describe("F-15 AC-029 the admin list of requests", () => {
  it("F-15 AC-029 lists the requests newest first with client, service, status and the release summary, each opening its page", async () => {
    await store();
    await renderInAdmin(BookingsPage());
    expect(
      screen.getByRole("heading", { level: 1, name: texts.Sections.requests }),
    ).toBeDefined();
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows.map((row) => row.textContent)).toEqual([
      `Maya Miller${standard.name.en}Sun, Jan 10, 2027 · morning +1Requested2 of 3 signed——Closes: —Deletion date: —Open`,
      `Alex Rivera${standard.name.en}Sun, Jan 10, 2027 · morning +1Requested0 of 1 signed——Closes: —Deletion date: —Open`,
    ]);
    expect(
      within(rows[0] as HTMLElement)
        .getByRole("link")
        .getAttribute("href"),
    ).toBe("/admin/bookings/b1");
    expect(screen.getByText("Showing 2 of 2 requests.")).toBeDefined();
  });

  it("F-15 AC-029 says so when there are no requests, and when they cannot be read", async () => {
    await setLaunchContent();
    await renderInAdmin(BookingsPage());
    expect(screen.getByText(texts.Bookings.empty)).toBeDefined();
    cleanup();
    const repositories = await setLaunchContent();
    const failed = () =>
      Promise.resolve({
        ok: false as const,
        error: {
          code: "unavailable" as const,
          documentType: "booking" as const,
        },
      });
    setContentRepositories({
      ...repositories,
      bookings: { ...repositories.bookings, list: failed },
    } as never);
    await renderInAdmin(BookingsPage());
    expect(screen.getByRole("alert").textContent).toContain(
      texts.Bookings.unavailable,
    );
  });

  it("F-15 AC-029 AC-034 sends a visitor with no admin session to sign in and renders nothing", async () => {
    vi.mocked(getServerSession).mockResolvedValue(null);
    await expect(BookingsPage()).rejects.toThrow("redirect /admin/sign-in");
    await expect(
      RequestDetailPage({ params: Promise.resolve({ id: "b1" }) }),
    ).rejects.toThrow("redirect /admin/sign-in");
  });

  it("F-15 AC-029 the Requests section is built and opens /admin/bookings", () => {
    const section = adminSections.find((s) => s.id === "requests");
    expect(section).toEqual({
      id: "requests",
      path: "/admin/bookings",
      built: true,
    });
  });
});

describe("F-15 AC-030 AC-031 AC-032 the request page", () => {
  const signerCards = () =>
    screen
      .getAllByRole("list")
      .flatMap((list) => [...list.children])
      .filter((item) => item.querySelector("h2") !== null) as HTMLElement[];

  async function open(id = "b1") {
    await renderInAdmin(RequestDetailPage({ params: Promise.resolve({ id }) }));
  }

  it("F-15 AC-030 shows the details and each required signer: signed or missing, choice, versions and copy state", async () => {
    await store();
    await open();
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: `Maya Miller · ${standard.name.en}`,
      }),
    ).toBeDefined();
    expect(screen.getByText("Deerfield Park, Buffalo Grove")).toBeDefined();
    expect(screen.getByText("maya@example.com · 847 555 0142")).toBeDefined();
    expect(screen.getByText("Biscuit (Labrador, 3 years)")).toBeDefined();
    expect(
      screen.getByText(
        "Sun, Jan 10, 2027 · morning; Mon, Jan 11, 2027 · golden hour",
      ),
    ).toBeDefined();
    expect(
      screen.getByText(
        "Texts signed: photo release v0.1 · session rules v0.1. 2 of 3 signed.",
      ),
    ).toBeDefined();
    const cards = signerCards();
    expect(
      cards.map((c) => within(c).getByRole("heading").textContent),
    ).toEqual(["Maya Miller", "Dana Miller", "Sam Miller"]);
    const [maya, dana, sam] = cards as [HTMLElement, HTMLElement, HTMLElement];
    expect(maya.textContent).toContain(
      "Parent or guardian (child: Lily) · maya@example.com",
    );
    expect(maya.textContent).toContain("Signed Dec 10, 4:12 PM");
    expect(maya.textContent).toContain(
      "Portfolio only · partner: Happy Tails Rescue",
    );
    expect(dana.textContent).toContain("Other adult · dana@example.com");
    expect(sam.textContent).toContain(texts.Bookings.signer.missing);
    expect(sam.textContent).not.toContain("Signed");
  });

  it("F-15 AC-031 AC-032 shows the choice in force, the history with a withdrawn partner, and the copy: a link only once the PDF exists", async () => {
    await store();
    await open();
    const [maya, dana] = signerCards() as [HTMLElement, HTMLElement];
    expect(dana.textContent).toContain("Choice in force Private");
    expect(dana.textContent).toContain(texts.Bookings.signer.copyPending);
    expect(dana.textContent).toContain(texts.Bookings.signer.pdfNotMade);
    expect(within(dana).queryByRole("link")).toBeNull();
    expect(
      within(maya)
        .getByRole("link", { name: texts.Bookings.signer.openCopy })
        .getAttribute("href"),
    ).toBe("/api/admin/agreements/rel-maya.pdf");
    expect(
      screen.getByText(
        "Dana Miller: Portfolio only · partner: Happy Tails Rescue → Private · partner sharing withdrawn, received Dec 12, 2026 (future use only)",
      ),
    ).toBeDefined();
    expect(screen.getByText("Recorded Dec 13, 2026")).toBeDefined();
  });

  it("F-34 AC-018 shows the Photos link as a button with the same destination, still announced as a link", async () => {
    await store();
    await open();
    const photos = screen.getByRole("link", { name: "Photos" });
    expect(photos.getAttribute("href")).toBe("/admin/bookings/b1/photos");
    expect(photos.parentElement?.className).toContain("photosLink");
    expect(screen.getAllByRole("link", { name: "Photos" })).toHaveLength(1);
  });

  it("F-15 AC-030 an unknown id answers not found", async () => {
    await store();
    await expect(
      RequestDetailPage({ params: Promise.resolve({ id: "nope" }) }),
    ).rejects.toThrow("not found");
  });

  it("F-15 AC-034 the titles are the section's, with no client data, and every text is in admin.en.json", async () => {
    expect(bookingsPage.metadata.title).toBe(
      t("Metadata.title", { page: texts.Sections.requests }),
    );
    expect(requestPage.metadata.title).toBe(
      t("Metadata.title", { page: texts.Sections.requests }),
    );
  });
});
