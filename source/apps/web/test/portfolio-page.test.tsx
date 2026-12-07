import { cleanup, within } from "@testing-library/react";
import type { PortfolioPhotoDocument } from "@wcs/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import PortfolioPage, {
  generateMetadata,
} from "../app/[locale]/portfolio/page";
import { ContentReadError } from "../site/content";
import { photoImageSize, photoImageUrl } from "../site/photo-image";
import {
  launchPhotos,
  setCatalogContent,
  setLaunchContent,
} from "./content-helpers";
import { messageAt, renderInLocale } from "./intl-helpers";

vi.mock(
  "next-intl/server",
  async () => (await import("./intl-helpers")).intlServer,
);

afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  await setLaunchContent();
});

type Locale = "en" | "es";
const locales: readonly Locale[] = ["en", "es"];
const prefix = { en: "", es: "/es" } as const;

const base = launchPhotos[0] as PortfolioPhotoDocument;
const photo = (
  id: string,
  filters: PortfolioPhotoDocument["filters"],
  published = true,
): PortfolioPhotoDocument => ({
  ...base,
  id,
  filters,
  published,
  description: { en: `${id} in English`, es: `${id} en español` },
});
const photos = [
  photo("a", ["dogs"]),
  photo("b", ["holiday"]),
  photo("c", ["dogs", "holiday"]),
  photo("hidden", ["dogs"], false),
  photo("d", ["gotcha-day"]),
];

async function render(
  locale: Locale,
  filter?: string | string[],
  content: readonly PortfolioPhotoDocument[] = photos,
) {
  await setCatalogContent({ photos: content });
  return renderInLocale(
    locale,
    await PortfolioPage({
      params: Promise.resolve({ locale }),
      searchParams: Promise.resolve(filter === undefined ? {} : { filter }),
    }),
  );
}

const alts = (container: HTMLElement) =>
  [...container.querySelectorAll("img")].map((img) => img.getAttribute("alt"));

describe("F-10 the Portfolio page", () => {
  it.each(locales)(
    "F-10 AC-010 shows in %s the heading, the lead, the five filter links and the published photos in order with alt, size and links to the web size",
    async (locale) => {
      const { container } = await render(locale);
      const view = within(container);
      expect(
        view.getByRole("heading", {
          level: 1,
          name: String(messageAt(locale, "Portfolio.title")),
        }),
      ).toBeTruthy();
      const links = view.getByRole("navigation", {
        name: String(messageAt(locale, "Portfolio.filtersLabel")),
      });
      const hrefs = [...links.querySelectorAll("a")].map((a) =>
        a.getAttribute("href"),
      );
      expect(hrefs).toEqual([
        `${prefix[locale]}/portfolio`,
        `${prefix[locale]}/portfolio?filter=dogs`,
        `${prefix[locale]}/portfolio?filter=pets-with-people`,
        `${prefix[locale]}/portfolio?filter=holiday`,
        `${prefix[locale]}/portfolio?filter=gotcha-day`,
      ]);
      expect(alts(container)).toEqual(
        ["a", "b", "c", "d"].map(
          (id) => `${id}${locale === "en" ? " in English" : " en español"}`,
        ),
      );
      const { width, height } = photoImageSize(base, "thumb");
      const first = container.querySelector("img");
      expect(first?.getAttribute("width")).toBe(String(width));
      expect(first?.getAttribute("height")).toBe(String(height));
      expect(
        [...container.querySelectorAll("ul a")].map((a) =>
          a.getAttribute("href"),
        ),
      ).toEqual(
        ["a", "b", "c", "d"].map((id) => photoImageUrl({ ...base, id }, "web")),
      );
    },
  );

  it("F-10 AC-010 loads the first row at once and the rest lazily", async () => {
    const many = ["a", "b", "c", "d", "e"].map((id) => photo(id, ["dogs"]));
    const { container } = await render("en", undefined, many);
    expect(
      [...container.querySelectorAll("img")].map((img) =>
        img.getAttribute("loading"),
      ),
    ).toEqual(["eager", "eager", "eager", "lazy", "lazy"]);
  });

  it.each([
    ["dogs", ["a", "c"]],
    ["holiday", ["b", "c"]],
    ["gotcha-day", ["d"]],
  ])(
    "F-10 AC-011 ?filter=%s shows only its photos in order, and marks its link",
    async (filter, ids) => {
      const { container } = await render("en", filter);
      expect(alts(container)).toEqual(ids.map((id) => `${id} in English`));
      const current = container.querySelectorAll('[aria-current="page"]');
      expect(current).toHaveLength(1);
      expect(current[0]?.getAttribute("href")).toBe(
        `/portfolio?filter=${filter}`,
      );
    },
  );

  it.each([undefined, "unknown", "", "DOGS"])(
    "F-10 AC-011 a missing or unknown filter (%j) shows All",
    async (filter) => {
      const { container } = await render("es", filter);
      expect(alts(container)).toHaveLength(4);
      expect(
        container.querySelector('[aria-current="page"]')?.getAttribute("href"),
      ).toBe("/es/portfolio");
    },
  );

  it("F-10 AC-011 a repeated filter uses the first value", async () => {
    const { container } = await render("en", ["holiday", "dogs"]);
    expect(alts(container)).toEqual(["b in English", "c in English"]);
  });

  it.each(locales)(
    "F-10 AC-012 a filter with no photo shows the message and a link to All in %s, no grid",
    async (locale) => {
      const { container } = await render(locale, "pets-with-people");
      expect(container.querySelector("ul, img")).toBeNull();
      expect(container.textContent).toContain(
        String(messageAt(locale, "Portfolio.noMatch")),
      );
      const link = within(container).getByRole("link", {
        name: String(messageAt(locale, "Portfolio.seeAll")),
      });
      expect(link.getAttribute("href")).toBe(`${prefix[locale]}/portfolio`);
    },
  );

  it.each(locales)(
    "F-10 AC-012 with no published photo shows the coming-soon message and the booking button in %s",
    async (locale) => {
      const { container } = await render(locale, "dogs", [
        photo("hidden", ["dogs"], false),
      ]);
      expect(container.querySelector("ul, img")).toBeNull();
      expect(container.textContent).toContain(
        String(messageAt(locale, "Portfolio.comingSoon")),
      );
      expect(
        within(container)
          .getByRole("link", {
            name: String(messageAt(locale, "Portfolio.book")),
          })
          .getAttribute("href"),
      ).toBe(`${prefix[locale]}/book`);
    },
  );

  it("F-10 AC-013 a failed read of the photos throws, so the site's error page answers", async () => {
    const repositories = await setLaunchContent();
    vi.spyOn(repositories.portfolioPhotos, "list").mockResolvedValue({
      ok: false,
      error: { code: "unavailable", documentType: "portfolioPhoto" },
    });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(
      PortfolioPage({
        params: Promise.resolve({ locale: "en" }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow(ContentReadError);
  });

  it("F-10 AC-013 the message files keep the same Portfolio keys", () => {
    const keys = (locale: Locale) =>
      Object.keys(messageAt(locale, "Portfolio") as object).sort();
    expect(keys("es")).toEqual(keys("en"));
  });

  it.each(locales)(
    "F-10 AC-014 sets the title and description in %s and loads no original or storage address",
    async (locale) => {
      const metadata = await generateMetadata({
        params: Promise.resolve({ locale }),
      });
      expect(metadata.title).toBe(
        `${String(messageAt(locale, "Pages.portfolio"))} — Wild Canine Studios`,
      );
      expect(metadata.description).toBeTruthy();
      const { container } = await render(locale);
      const html = container.innerHTML;
      expect(html).not.toContain("/original");
      expect(html).not.toMatch(/blob\.core|sig=|\.jpg/);
      for (const img of container.querySelectorAll("img")) {
        expect(img.getAttribute("src")).toContain("thumb");
      }
    },
  );
});
