import { LAUNCH_SERVICES, type BookingDocument, type Service } from "@wcs/core";
import { cleanup, render, screen, within } from "@testing-library/react";
import { getServerSession } from "next-auth/next";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import BookingsPage from "../app/admin/(frame)/bookings/page";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";
import { setContentRepositories } from "../site/content";
import { setLaunchContent } from "./content-helpers";

// The admin list with its filters, deposit column and overdue mark (F-16 screen 01).

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((to: string) => {
    throw new Error(`redirect ${to}`);
  }),
}));

const texts = adminMessages.Admin;
const [, , standard] = LAUNCH_SERVICES as [Service, Service, Service];

beforeEach(() => {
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
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

async function renderPage(filter?: string) {
  const page = BookingsPage({
    searchParams: Promise.resolve(filter === undefined ? {} : { filter }),
  });
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      {(await page) as ReactNode}
    </NextIntlClientProvider>,
  );
}

const booking = (
  id: string,
  name: string,
  createdAt: string,
  status: BookingDocument["status"],
  extra: Partial<BookingDocument> = {},
): BookingDocument =>
  ({
    id,
    type: "booking",
    client: { name, email: `${id}@example.com`, phone: "1" },
    pets: [{ name: "Biscuit", breed: "Lab", age: "3" }],
    childrenFirstNames: [],
    otherAdults: [],
    location: "Park",
    preferredTimes: [],
    preferredChoices: [{ date: "2027-01-10", band: "morning" }],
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
    status,
    reschedules: [],
    fingerprint: `fp-${id}`,
    createdAt,
    updatedAt: createdAt,
    ...extra,
  }) as BookingDocument;

async function store() {
  const repositories = await setLaunchContent();
  const put = (b: BookingDocument) => repositories.bookings.put(b);
  await put(
    booking("a", "Older Requested", "2026-12-01T10:00:00.000Z", "requested"),
  );
  await put(
    booking("b", "Newer Confirmed", "2026-12-09T10:00:00.000Z", "confirmed"),
  );
  await put(
    booking("c", "Late Payer", "2026-12-02T10:00:00.000Z", "awaiting_deposit", {
      depositDeadline: "2026-12-10T23:30:00.000Z",
    }),
  );
  await put(
    booking("d", "Soon Payer", "2026-12-03T10:00:00.000Z", "awaiting_deposit", {
      depositDeadline: "2026-12-12T23:30:00.000Z",
      preferredChoices: [
        { date: "2027-01-10", band: "morning" },
        { date: "2027-01-11", band: "afternoon" },
      ],
    }),
  );
  await put(
    booking(
      "e",
      "Gone Client",
      "2026-12-04T10:00:00.000Z",
      "cancelled_by_client",
    ),
  );
  return repositories;
}

const names = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getByRole("link").textContent);

describe("F-16 AC-001 AC-002 the admin list", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-11T18:00:00.000Z"));
  });

  it("F-16 AC-001 shows open requests by default, each group newest first, with every state a link carrying its count", async () => {
    await store();
    await renderPage();
    expect(names()).toEqual(["Soon Payer", "Late Payer", "Older Requested"]);
    const nav = screen.getByRole("navigation", {
      name: texts.Bookings.filtersLabel,
    });
    const links = within(nav).getAllByRole("link");
    expect(links.map((l) => [l.textContent, l.getAttribute("href")])).toEqual([
      ["Open (3)", "/admin/bookings?filter=open"],
      ["Requested (1)", "/admin/bookings?filter=requested"],
      ["Awaiting deposit (2)", "/admin/bookings?filter=awaiting_deposit"],
      ["Confirmed (1)", "/admin/bookings?filter=confirmed"],
      ["Session and gallery (0)", "/admin/bookings?filter=in_progress"],
      ["Declined (0)", "/admin/bookings?filter=declined"],
      ["Cancelled (1)", "/admin/bookings?filter=cancelled"],
      ["All (5)", "/admin/bookings?filter=all"],
    ]);
    expect(links[0]?.getAttribute("aria-current")).toBe("page");
    expect(screen.getByText(/Showing 3 of 5 requests\./)).toBeDefined();
  });

  it("F-16 AC-001 filters by state, puts the open groups first under All, and falls back to open for an unknown value", async () => {
    await store();
    await renderPage("confirmed");
    expect(names()).toEqual(["Newer Confirmed"]);
    cleanup();
    await renderPage("cancelled");
    expect(names()).toEqual(["Gone Client"]);
    cleanup();
    await renderPage("all");
    expect(names()).toEqual([
      "Soon Payer",
      "Late Payer",
      "Older Requested",
      "Newer Confirmed",
      "Gone Client",
    ]);
    expect(screen.getByText(/Showing 5 of 5 requests\./)).toBeDefined();
    cleanup();
    await renderPage("nonsense");
    expect(names()).toHaveLength(3);
  });

  it("F-16 AC-002 shows the date asked, the deposit due and a red overdue mark with its date for an overdue deposit", async () => {
    await store();
    await renderPage("awaiting_deposit");
    const [soon, late] = screen.getAllByRole("row").slice(1) as [
      HTMLElement,
      HTMLElement,
    ];
    expect(soon.textContent).toContain("Sun, Jan 10, 2027 · morning +1");
    expect(late.textContent).not.toContain("+1");
    expect(soon.textContent).toContain("Dec 12, 5:30 PM");
    expect(within(soon).queryByText(/Overdue/)).toBeNull();
    expect(within(late).getByText("Overdue · Dec 10")).toBeDefined();
    expect(
      screen.getByText(new RegExp(texts.Bookings.overdueNote)),
    ).toBeDefined();
  });

  it("F-16 AC-002 shows the held holiday slot instead of a preferred date", async () => {
    const repositories = await setLaunchContent();
    await repositories.bookings.put(
      booking("h", "Holiday Client", "2026-12-01T10:00:00.000Z", "requested", {
        holidaySlot: { holidayDateId: "missing", startTime: "10:00" },
      } as Partial<BookingDocument>),
    );
    await renderPage();
    expect(screen.getByText("10:00 AM slot")).toBeDefined();
  });

  it("F-16 AC-001 says so when a state has no requests, and when there are none at all", async () => {
    await store();
    await renderPage("declined");
    expect(screen.getByText(texts.Bookings.emptyFilter)).toBeDefined();
    expect(screen.getByRole("navigation")).toBeDefined();
    cleanup();
    await setLaunchContent();
    await renderPage();
    expect(screen.getByText(texts.Bookings.empty)).toBeDefined();
    expect(
      screen.queryByRole("navigation", { name: texts.Bookings.filtersLabel }),
    ).toBeNull();
  });
});

describe("F-16 AC-005 the list is guarded and safe", () => {
  it("F-16 AC-005 says the requests cannot be read when the store fails, with no client data", async () => {
    const repositories = await setLaunchContent();
    setContentRepositories({
      ...repositories,
      bookings: {
        ...repositories.bookings,
        list: () =>
          Promise.resolve({
            ok: false as const,
            error: {
              code: "unavailable" as const,
              documentType: "booking" as const,
            },
          }),
      },
    } as never);
    await renderPage();
    expect(screen.getByRole("alert").textContent).toContain(
      texts.Bookings.unavailable,
    );
  });

  it("F-16 AC-005 sends a visitor with no admin session to sign in", async () => {
    vi.mocked(getServerSession).mockResolvedValue(null);
    await expect(
      BookingsPage({ searchParams: Promise.resolve({}) }),
    ).rejects.toThrow("redirect /admin/sign-in");
  });
});
