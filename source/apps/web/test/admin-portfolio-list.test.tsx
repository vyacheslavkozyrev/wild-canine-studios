import type { PortfolioPhotoDocument } from "@wcs/core";
import { createMemoryPortfolioPhotoRepository } from "@wcs/server";
import { cleanup, render, screen, within } from "@testing-library/react";
import { getServerSession } from "next-auth/next";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { adminSections } from "../admin/sections";
import PortfolioPage, * as portfolioPage from "../app/admin/(frame)/portfolio/page";
import { PortfolioOrder } from "../components/admin/portfolio/portfolio-order";
import { ADMIN_LOCALE, adminMessages, adminTranslator } from "../i18n/admin";
import { setContentRepositories } from "../site/content";
import {
  failingRead,
  setCatalogContent,
  setLaunchContent,
} from "./content-helpers";

// The Portfolio list at `/admin/portfolio` (F-10 screens 07, 09, 10 and 18).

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

function wrap(children: ReactNode) {
  return (
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      {children}
    </NextIntlClientProvider>
  );
}

async function renderInAdmin(page: Promise<ReactNode>) {
  render(wrap(await page));
}

const photo = (
  id: string,
  values: Partial<PortfolioPhotoDocument> = {},
): PortfolioPhotoDocument => ({
  id,
  type: "portfolioPhoto",
  width: 1600,
  height: 2000,
  description: { en: `Photo ${id}`, es: `Foto ${id}` },
  caption: { en: "", es: "" },
  filters: ["dogs"],
  imageVersion: `v-${id}`,
  order: 1,
  published: true,
  bestPhoto: false,
  updatedAt: "2026-12-05T10:00:00.000Z",
  ...values,
});

/** The address an image asks for (the test setup wraps it for the optimizer,
 * which the site's config turns off). */
const imageAddress = (alt: string) => {
  const src = screen.getByAltText(alt).getAttribute("src") ?? "";
  return new URL(src, "http://localhost").searchParams.get("url") ?? src;
};

/** Each body row's cells with the address its link opens. */
const rows = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => {
      const cells = [...row.children].map((cell) => cell.textContent);
      return `${cells.join(" | ")} ${row.querySelector("a")?.getAttribute("href") ?? ""}`;
    });

describe("F-10 AC-018 the photos list", () => {
  it("F-10 AC-018 lists every photo, published or not, in order: thumbnail with the English description as alt, description link, caption, filters, status tags and source", async () => {
    await setCatalogContent({
      photos: [
        photo("a", {
          caption: { en: "Autumn light", es: "Luz de otoño" },
          bestPhoto: true,
          filters: ["dogs", "gotcha-day"],
        }),
        photo("b", {
          published: false,
          filters: ["pets-with-people", "holiday"],
          sourceBookingId: "booking-1",
        }),
      ],
    });
    await renderInAdmin(PortfolioPage({ searchParams: Promise.resolve({}) }));
    expect(
      screen.getByRole("heading", { level: 1, name: texts.Sections.portfolio }),
    ).toBeDefined();
    expect(screen.getByText(texts.Portfolio.lead)).toBeDefined();
    const table = screen.getByRole("table", {
      name: texts.Sections.portfolio,
    });
    expect(
      [...table.querySelectorAll("thead th")].map((cell) => cell.textContent),
    ).toEqual(Object.values(texts.Portfolio.columns));
    expect(rows()).toEqual([
      " | Photo aCaption: Autumn light | Dogs, Gotcha Day | PublishedBest photo | Uploaded directly | Move down /admin/portfolio/a",
      " | Photo b | Pets with People, Holiday | Not published | From a sessionRelease not found | Move up /admin/portfolio/b",
    ]);
    expect(portfolioPage.metadata.title).toBe(
      t("Metadata.title", { page: texts.Sections.portfolio }),
    );
    expect(imageAddress("Photo a")).toBe(
      "/api/admin/portfolio/a/image/thumb?v=v-a",
    );
    expect(imageAddress("Photo b")).toBe(
      "/api/admin/portfolio/b/image/thumb?v=v-b",
    );
  });

  it.each([
    ["private", "Release: Private"],
    ["pet_only", "Release: Pet only"],
    ["portfolio_only", "Release: Portfolio only"],
    ["full_promotion", "Release: Full promotion"],
  ] as const)(
    "F-10 AC-018 a session photo shows the %s release choice",
    (choice, shown) => {
      render(
        wrap(
          <PortfolioOrder
            labelledBy="x"
            filterNames={{}}
            photos={[
              {
                photo: photo("s", { sourceBookingId: "b" }),
                source: {
                  kind: "session",
                  release: { choice, partnerSharing: { share: false } },
                },
              },
            ]}
          />,
        ),
      );
      const row = screen.getAllByRole("row")[1] as HTMLElement;
      expect(
        within(row).getByText(texts.Portfolio.source.session),
      ).toBeDefined();
      expect(within(row).getByText(shown)).toBeDefined();
    },
  );

  it('F-10 AC-018 "Add a photo" opens /admin/portfolio/new', async () => {
    await renderInAdmin(PortfolioPage({ searchParams: Promise.resolve({}) }));
    const add = screen.getAllByRole("link", { name: texts.Portfolio.add });
    expect(add.map((link) => link.getAttribute("href"))).toEqual([
      "/admin/portfolio/new",
    ]);
  });

  it("F-10 AC-018 Portfolio is a built section, so its not-available page and dashboard note go", () => {
    expect(adminSections.find((s) => s.id === "portfolio")).toEqual({
      id: "portfolio",
      path: "/admin/portfolio",
      built: true,
    });
  });
});

describe("F-31 the photos list and the filters", () => {
  it('F-31 AC-006 "Manage filters" opens /admin/portfolio/filters', async () => {
    await renderInAdmin(PortfolioPage({ searchParams: Promise.resolve({}) }));
    const link = screen.getByRole("link", {
      name: texts.Portfolio.manageFilters,
    });
    expect(link.getAttribute("href")).toBe("/admin/portfolio/filters");
  });

  it("F-31 AC-013 shows each photo's filters by their English names from the list", async () => {
    const launch = await setLaunchContent();
    const stored = await launch.portfolioFilters.get();
    if (!stored.ok || stored.value === null) throw new Error("no filter list");
    await launch.portfolioFilters.put({
      ...stored.value,
      filters: stored.value.filters.map((item) =>
        item.key === "dogs"
          ? { ...item, name: { en: "Good dogs", es: "Perros" } }
          : item,
      ),
    });
    const photos = createMemoryPortfolioPhotoRepository();
    await photos.put(photo("a", { filters: ["dogs", "gotcha-day"], order: 1 }));
    setContentRepositories({ ...launch, portfolioPhotos: photos });
    await renderInAdmin(PortfolioPage({ searchParams: Promise.resolve({}) }));
    expect(rows()).toEqual([
      " | Photo a | Good dogs, Gotcha Day | Published | Uploaded directly |  /admin/portfolio/a",
    ]);
  });

  it("F-31 AC-013 a filter key the list lacks is shown as it is", () => {
    render(
      wrap(
        <PortfolioOrder
          labelledBy="x"
          filterNames={{ dogs: "Dogs" }}
          photos={[
            {
              photo: photo("k", { filters: ["dogs", "gone"] }),
              source: { kind: "direct" },
            },
          ]}
        />,
      ),
    );
    expect(screen.getByText("Dogs, gone")).toBeDefined();
  });
});

describe("F-10 AC-020 no photos and photos that can't be read", () => {
  it('F-10 AC-020 with no photos shows "No photos yet." and "Add a photo"', async () => {
    await setCatalogContent({ photos: [] });
    await renderInAdmin(PortfolioPage({ searchParams: Promise.resolve({}) }));
    expect(screen.getByText(texts.Portfolio.empty)).toBeDefined();
    expect(screen.getByText(texts.Portfolio.emptyHint)).toBeDefined();
    expect(screen.queryByRole("table")).toBeNull();
    expect(
      screen
        .getAllByRole("link", { name: texts.Portfolio.add })
        .map((link) => link.getAttribute("href")),
    ).toEqual(["/admin/portfolio/new", "/admin/portfolio/new"]);
  });

  it.each(["unavailable", "invalid_document"] as const)(
    'F-10 AC-020 a %s read shows "Couldn\'t load the photos." and no photo data, and logs the type and code only',
    async (code) => {
      const launch = await setLaunchContent();
      setContentRepositories({
        ...launch,
        ...failingRead("portfolioPhotos", code),
      });
      const logged = vi.spyOn(console, "error").mockReturnValue();
      await renderInAdmin(PortfolioPage({ searchParams: Promise.resolve({}) }));
      expect(screen.getByRole("alert").textContent).toBe(
        texts.Portfolio.unavailable,
      );
      expect(screen.queryByRole("table")).toBeNull();
      expect(screen.queryByRole("img")).toBeNull();
      expect(screen.queryByText(texts.Portfolio.empty)).toBeNull();
      expect(logged.mock.calls).toEqual([
        [`content read failed: portfolioPhoto ${code}`],
      ]);
    },
  );
});
