import type { HolidayDateDocument } from "@wcs/core";
import { cleanup, render, screen } from "@testing-library/react";
import { getServerSession } from "next-auth/next";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { adminSections } from "../admin/sections";
import HolidaysPage, * as holidaysPage from "../app/admin/(frame)/holidays/page";
import { ADMIN_LOCALE, adminMessages, adminTranslator } from "../i18n/admin";
import { setContentRepositories } from "../site/content";
import { formatAdminDate } from "../site/format";
import { setLaunchContent } from "./content-helpers";

// The holiday dates list at `/admin/holidays` (F-12 screens 01 to 03).

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));

const texts = adminMessages.Admin;
const t = adminTranslator();
const updatedAt = "2026-12-01T00:00:00.000Z";

beforeEach(async () => {
  vi.stubEnv("ADMIN_EMAIL", "owner@example.com");
  vi.stubEnv("AUTH_SECRET", "secret-value-for-tests-only-0123456789");
  vi.stubEnv("AUTH_GOOGLE_ID", "google-client-id-value");
  vi.stubEnv("AUTH_GOOGLE_SECRET", "google-client-secret-value");
  vi.stubEnv("AUTH_URL", "https://wildcaninestudios.com");
  // The guard writes NEXTAUTH_URL; undone after each test.
  vi.stubEnv("NEXTAUTH_URL", undefined);
  vi.mocked(getServerSession).mockResolvedValue({
    user: { email: "owner@example.com", name: "Google Name" },
    expires: "2027-01-01",
  });
  await setLaunchContent();
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function renderInAdmin(page: Promise<ReactNode>) {
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      {await page}
    </NextIntlClientProvider>,
  );
}

const holiday = (
  id: string,
  date: string,
  values: Partial<HolidayDateDocument> = {},
): HolidayDateDocument => ({
  type: "holidayDate",
  version: 0,
  id,
  date,
  deliveryDate: "2026-12-19",
  published: true,
  slots: [
    { startTime: "10:00", endTime: "10:20", status: "free" },
    { startTime: "10:20", endTime: "10:40", status: "free" },
    { startTime: "10:40", endTime: "11:00", status: "free" },
  ],
  updatedAt,
  ...values,
});

async function store(...dates: HolidayDateDocument[]) {
  const repositories = await setLaunchContent();
  for (const date of dates) {
    const put = await repositories.holidayDates.put(date);
    if (!put.ok) throw new Error("put");
  }
}

/** Each body row: its cells' values (the phone card's labels left out, they
 * are the last text node's neighbours), then the address the date opens. */
const rows = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => {
      const cells = [...row.children].map(
        (cell) => cell.lastChild?.textContent ?? "",
      );
      const link = row.querySelector("a")?.getAttribute("href");
      return `${cells.join(" | ")} ${link ?? ""}`;
    });

/** A repository of the dates whose every call fails with `unavailable`. */
async function failingDates() {
  const repositories = await setLaunchContent();
  const failed = () =>
    Promise.resolve({
      ok: false as const,
      error: {
        code: "unavailable" as const,
        documentType: "holidayDate" as const,
      },
    });
  setContentRepositories({
    ...repositories,
    holidayDates: {
      get: failed,
      list: failed,
      put: failed,
      putIfVersion: failed,
      delete: failed,
    },
  });
}

describe("F-12 AC-007 the holiday dates list", () => {
  it("F-12 AC-007 lists every date in date order: date linking to its page, times, delivery date, status and the four counts", async () => {
    await store(
      holiday("c", "2026-12-13", {
        published: false,
        slots: [
          { startTime: "10:00", endTime: "10:20", status: "held" },
          { startTime: "10:20", endTime: "10:40", status: "booked" },
          { startTime: "10:40", endTime: "11:00", status: "closed" },
          { startTime: "11:00", endTime: "11:20", status: "free" },
        ],
      }),
      holiday("a", "2026-12-05"),
      holiday("b", "2026-12-06"),
    );
    await renderInAdmin(HolidaysPage({ searchParams: Promise.resolve({}) }));
    expect(
      screen.getByRole("heading", { level: 1, name: texts.Sections.holidays }),
    ).toBeDefined();
    expect(screen.getByText(texts.Holidays.lead)).toBeDefined();
    const table = screen.getByRole("table", { name: texts.Sections.holidays });
    expect(
      [...table.querySelectorAll("thead th")].map((cell) => cell.textContent),
    ).toEqual(Object.values(texts.Holidays.columns));
    expect(rows()).toEqual([
      "Sat, Dec 5, 2026 | 10:00–10:20, 10:20–10:40, 10:40–11:00 | Dec 19, 2026 | Published | 3 | 0 | 0 | 0 /admin/holidays/a",
      "Sun, Dec 6, 2026 | 10:00–10:20, 10:20–10:40, 10:40–11:00 | Dec 19, 2026 | Published | 3 | 0 | 0 | 0 /admin/holidays/b",
      "Sun, Dec 13, 2026 | 10:00–10:20, 10:20–10:40, 10:40–11:00, 11:00–11:20 | Dec 19, 2026 | Draft | 1 | 1 | 1 | 1 /admin/holidays/c",
    ]);
    expect(screen.getByText(texts.Holidays.note)).toBeDefined();
    expect(holidaysPage.metadata.title).toBe(
      t("Metadata.title", { page: texts.Sections.holidays }),
    );
  });

  it("F-12 AC-007 shows a date's windows in time order, one window or several, each of its own length", async () => {
    await store(
      holiday("one", "2026-12-06", {
        slots: [{ startTime: "10:00", endTime: "11:00", status: "free" }],
      }),
      holiday("many", "2026-12-05", {
        slots: [
          { startTime: "11:00", endTime: "11:45", status: "free" },
          { startTime: "10:00", endTime: "10:30", status: "booked" },
        ],
      }),
    );
    await renderInAdmin(HolidaysPage({ searchParams: Promise.resolve({}) }));
    expect(
      screen
        .getAllByRole("columnheader")
        .map((cell) => cell.textContent)
        .slice(0, 2),
    ).toEqual(["Date", "Windows"]);
    expect(rows()).toEqual([
      "Sat, Dec 5, 2026 | 10:00–10:30, 11:00–11:45 | Dec 19, 2026 | Published | 1 | 0 | 1 | 0 /admin/holidays/many",
      "Sun, Dec 6, 2026 | 10:00–11:00 | Dec 19, 2026 | Published | 1 | 0 | 0 | 0 /admin/holidays/one",
    ]);
  });

  it('F-12 AC-007 "Add a holiday date" opens /admin/holidays/new', async () => {
    await store(holiday("a", "2026-12-05"));
    await renderInAdmin(HolidaysPage({ searchParams: Promise.resolve({}) }));
    const add = screen.getByRole("link", { name: texts.Holidays.add });
    expect(add.getAttribute("href")).toBe("/admin/holidays/new");
  });

  it("F-12 AC-007 with no dates says so and still offers the add link", async () => {
    await renderInAdmin(HolidaysPage({ searchParams: Promise.resolve({}) }));
    expect(screen.getByText(texts.Holidays.empty)).toBeDefined();
    expect(screen.getByText(texts.Holidays.emptyHint)).toBeDefined();
    expect(screen.queryByRole("table")).toBeNull();
    expect(
      screen
        .getByRole("link", { name: texts.Holidays.add })
        .getAttribute("href"),
    ).toBe("/admin/holidays/new");
  });

  it("F-12 AC-007 Holiday dates is a built section: its shortcut opens /admin/holidays, not the not-available page", () => {
    expect(adminSections.find((s) => s.id === "holidays")).toEqual({
      id: "holidays",
      path: "/admin/holidays",
      built: true,
    });
  });

  it.each([
    ["2026-12-05", "Sat, Dec 5, 2026"],
    ["2026-12-13", "Sun, Dec 13, 2026"],
    ["2027-01-01", "Fri, Jan 1, 2027"],
  ])("F-12 AC-007 shows %s as %s whatever the time zone", (date, shown) => {
    expect(formatAdminDate(date)).toBe(shown);
  });
});

describe("F-12 AC-009 the dates can't be read", () => {
  it("F-12 AC-009 shows the error in place of the list and the add link, with no data, and logs the type and code only", async () => {
    await failingDates();
    const logged = vi.spyOn(console, "error").mockReturnValue();
    await renderInAdmin(HolidaysPage({ searchParams: Promise.resolve({}) }));
    expect(
      screen.getByRole("heading", { level: 1, name: texts.Sections.holidays }),
    ).toBeDefined();
    expect(screen.getByRole("alert").textContent).toBe(
      texts.Holidays.unavailable,
    );
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByText(texts.Holidays.empty)).toBeNull();
    expect(logged.mock.calls).toEqual([
      ["content read failed: holidayDate unavailable"],
    ]);
  });
});
