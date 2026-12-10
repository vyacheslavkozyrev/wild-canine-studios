import type { PortfolioPhotoDocument } from "@wcs/core";
import { cleanup, render, screen } from "@testing-library/react";
import { createMemoryPortfolioPhotoRepository } from "@wcs/server";
import { getServerSession } from "next-auth/next";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import FiltersPage, * as filtersPage from "../app/admin/(frame)/portfolio/filters/page";
import { ADMIN_LOCALE, adminMessages, adminTranslator } from "../i18n/admin";
import { setContentRepositories } from "../site/content";
import { setLaunchContent } from "./content-helpers";

// The filters at `/admin/portfolio/filters` (F-31 screens 01, 05 and 10).

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

const texts = adminMessages.Admin;
const t = adminTranslator();

beforeEach(async () => {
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
  await setLaunchContent();
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function renderPage() {
  const page: ReactNode = await FiltersPage();
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      {page}
    </NextIntlClientProvider>,
  );
}

const photo = (id: string, filters: string[]): PortfolioPhotoDocument => ({
  id,
  type: "portfolioPhoto",
  width: 1600,
  height: 2000,
  description: { en: `Photo ${id}`, es: `Foto ${id}` },
  caption: { en: "", es: "" },
  filters,
  imageVersion: `v-${id}`,
  order: 1,
  published: false,
  bestPhoto: false,
  updatedAt: "2026-12-05T10:00:00.000Z",
});

describe("F-31 AC-006 the filters list", () => {
  it("F-31 AC-006 lists the filters in order with both names and the photos that use each, unpublished too", async () => {
    const launch = await setLaunchContent();
    const photos = createMemoryPortfolioPhotoRepository();
    await photos.put(photo("a", ["dogs", "holiday"]));
    await photos.put({ ...photo("b", ["dogs"]), order: 2 });
    await photos.put({ ...photo("c", ["gotcha-day"]), order: 3 });
    setContentRepositories({ ...launch, portfolioPhotos: photos });
    await renderPage();
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: texts.PortfolioFilters.title,
      }),
    ).toBeDefined();
    expect(screen.getByText(texts.PortfolioFilters.lead)).toBeDefined();
    const rows = screen
      .getAllByRole("row")
      .slice(1)
      .map((row) =>
        [...row.children].map((cell) => cell.textContent).join(" | "),
      );
    expect(rows).toEqual([
      "Dogs | Perros | 2 photos | Move downRenameRemove",
      "Pets with People | Mascotas con personas | Not used | Move upMove downRenameRemove",
      "Holiday | Fiestas | 1 photo | Move upMove downRenameRemove",
      "Gotcha Day | Día de adopción | 1 photo | Move upRenameRemove",
    ]);
    expect(filtersPage.metadata.title).toBe(
      t("Metadata.title", { page: texts.PortfolioFilters.title }),
    );
  });

  it("F-31 AC-006 the breadcrumb leads back to the portfolio", async () => {
    await renderPage();
    const back = screen.getByRole("link", { name: texts.Sections.portfolio });
    expect(back.getAttribute("href")).toBe("/admin/portfolio");
  });

  it("F-31 AC-006 a visitor who is not signed in gets no filter data", async () => {
    vi.mocked(getServerSession).mockResolvedValue(null);
    await expect(FiltersPage()).rejects.toThrow();
  });
});

describe("F-31 AC-011 filters that can't be read", () => {
  it.each(["unavailable", "invalid_document"] as const)(
    "F-31 AC-011 a %s read shows the message and no filter data",
    async (code) => {
      const launch = await setLaunchContent();
      const failed = () =>
        Promise.resolve({
          ok: false as const,
          error: { code, documentType: "portfolioFilters" as const },
        });
      setContentRepositories({
        ...launch,
        portfolioFilters: { get: failed, put: failed },
      });
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      await renderPage();
      expect(screen.getByRole("alert").textContent).toContain(
        texts.PortfolioFilters.unavailable,
      );
      expect(screen.queryByRole("table")).toBeNull();
      expect(screen.queryByText("Dogs")).toBeNull();
      expect(
        screen
          .getByRole("link", { name: texts.PortfolioFilters.tryAgain })
          .getAttribute("href"),
      ).toBe("/admin/portfolio/filters");
      expect(log).toHaveBeenCalledTimes(1);
    },
  );
});
