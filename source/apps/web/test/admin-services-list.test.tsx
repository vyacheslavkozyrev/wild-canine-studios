import type { Service } from "@wcs/core";
import { cleanup, render, screen } from "@testing-library/react";
import { getServerSession } from "next-auth/next";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { adminSections } from "../admin/sections";
import ServicesPage, * as servicesPage from "../app/admin/(frame)/services/page";
import { ADMIN_LOCALE, adminMessages, adminTranslator } from "../i18n/admin";
import { setContentRepositories } from "../site/content";
import { formatDollars } from "../site/format";
import {
  failingRead,
  setCatalogContent,
  setLaunchContent,
} from "./content-helpers";

// The services list at `/admin/services` (F-11 screens 01, 04 and 13).

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));

const texts = adminMessages.Admin;
const t = adminTranslator();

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

/** Each body row's cells but the Move buttons (`admin-services-order`), then
 * the address its link opens. */
const rows = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => {
      const cells = [...row.children]
        .slice(0, -1)
        .map((cell) => cell.textContent);
      const link = row.querySelector("a")?.getAttribute("href");
      return `${cells.join(" | ")} ${link ?? ""}`;
    });

const service = (
  id: string,
  name: string,
  values: Partial<Service> & Pick<Service, "sortOrder">,
): Service => ({
  id,
  name: { en: name, es: `${name} (es)` },
  description: { en: "A session.", es: "Una sesión." },
  sessionMinutes: 30,
  photoCount: 1,
  priceCents: 15000,
  availability: "any_date",
  active: true,
  ...values,
});

describe("F-11 AC-004 AC-005 the services list", () => {
  it("F-11 AC-005 AC-004 lists the launch services in order: name linking to the service, length, photos, price, availability and status", async () => {
    await renderInAdmin(ServicesPage());
    expect(
      screen.getByRole("heading", { level: 1, name: texts.Sections.services }),
    ).toBeDefined();
    expect(screen.getByText(texts.Services.lead)).toBeDefined();
    const table = screen.getByRole("table", { name: texts.Sections.services });
    const columns = [...table.querySelectorAll("thead th")].map(
      (cell) => cell.textContent,
    );
    expect(columns).toEqual(Object.values(texts.Services.columns));
    expect(rows()).toEqual([
      "Holiday mini | 20 min | 5 photos | $100.00 | Holiday dates only | Active /admin/services/holiday-mini",
      "Gotcha Day | 45 min | 10 photos | $175.00 | Any date | Active /admin/services/gotcha-day",
      "Standard | 60 min | 15 photos | $200.00 | Any date | Active /admin/services/standard",
    ]);
    expect(servicesPage.metadata.title).toBe(
      t("Metadata.title", { page: texts.Sections.services }),
    );
  });

  it('F-11 AC-004 "Add a service" opens /admin/services/new', async () => {
    await renderInAdmin(ServicesPage());
    const add = screen.getByRole("link", { name: texts.Services.add });
    expect(add.getAttribute("href")).toBe("/admin/services/new");
  });

  it("F-11 AC-004 lists inactive services too, in sort order, with the Inactive tag and one photo in the singular", async () => {
    await setCatalogContent({
      services: [
        service("standard", "Standard", { sortOrder: 3, priceCents: 125050 }),
        service("puppy", "Puppy portrait", {
          sortOrder: 1,
          active: false,
          availability: "holiday",
        }),
        service("gotcha-day", "Gotcha Day", { sortOrder: 2, photoCount: 10 }),
      ],
    });
    await renderInAdmin(ServicesPage());
    expect(rows()).toEqual([
      "Puppy portrait | 30 min | 1 photo | $150.00 | Holiday dates only | Inactive /admin/services/puppy",
      "Gotcha Day | 30 min | 10 photos | $150.00 | Any date | Active /admin/services/gotcha-day",
      "Standard | 30 min | 1 photo | $1,250.50 | Any date | Active /admin/services/standard",
    ]);
  });

  it("F-11 AC-004 Services is a built section: its shortcut opens /admin/services, not the not-available page", () => {
    expect(adminSections.find((s) => s.id === "services")).toEqual({
      id: "services",
      path: "/admin/services",
      built: true,
    });
  });
});

describe("F-11 AC-006 the services can't be read", () => {
  it.each([
    ["services", "service"],
    ["pricingSettings", "pricingSettings"],
  ] as const)(
    'F-11 AC-006 an unavailable %s read shows "Couldn\'t load the services." in place of the list and the form, with no service data, and logs the type and code only',
    async (repository, documentType) => {
      const launch = await setLaunchContent();
      setContentRepositories({
        ...launch,
        ...failingRead(repository, "unavailable"),
      });
      const logged = vi.spyOn(console, "error").mockReturnValue();
      await renderInAdmin(ServicesPage());
      expect(
        screen.getByRole("heading", {
          level: 1,
          name: texts.Sections.services,
        }),
      ).toBeDefined();
      expect(screen.getByRole("alert").textContent).toBe(
        texts.Services.unavailable,
      );
      expect(screen.getByText(texts.Services.reload)).toBeDefined();
      expect(screen.queryByRole("table")).toBeNull();
      expect(screen.queryByRole("link")).toBeNull();
      expect(screen.queryByText(texts.Services.lead)).toBeNull();
      expect(document.body.textContent).not.toMatch(/Gotcha Day|\$/);
      expect(logged.mock.calls).toEqual([
        [`content read failed: ${documentType} unavailable`],
      ]);
    },
  );
});

describe("F-11 AC-004 amounts in the admin area", () => {
  it.each([
    [0, "$0.00"],
    [5, "$0.05"],
    [100, "$1.00"],
    [17500, "$175.00"],
    [12550, "$125.50"],
    [125000000, "$1,250,000.00"],
  ])("F-11 AC-004 shows %i cents as %s", (cents, shown) => {
    expect(formatDollars(cents)).toBe(shown);
  });

  it.each([1.5, Number.NaN, -100])(
    "F-11 AC-004 refuses %s, which is not a whole number of cents",
    (cents) => {
      expect(() => formatDollars(cents)).toThrow(
        `formatDollars: ${String(cents)} is not a whole number of cents`,
      );
    },
  );
});
