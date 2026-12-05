import { cleanup, within } from "@testing-library/react";
import { LAUNCH_SERVICES, type Service } from "@wcs/core";
import {
  createPortfolioMock,
  FEATURED_PHOTOS,
  type PortfolioPhoto,
} from "@wcs/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import HomePage from "../app/[locale]/page";
import { Home } from "../components/home/home";
import { loadHomeText } from "../components/home/home-text";
import { formatUsd } from "../site/format";
import {
  launchStudio,
  setCatalogContent,
  setLaunchContent,
} from "./content-helpers";
import { renderInLocale } from "./intl-helpers";

vi.mock(
  "next-intl/server",
  async () => (await import("./intl-helpers")).intlServer,
);

afterEach(async () => {
  cleanup();
  await setLaunchContent();
});

const locales = ["en", "es"] as const;
type Locale = (typeof locales)[number];

const texts = {
  en: {
    work: "Some favourites",
    workLink: "Full portfolio →",
    soon: "Photos coming soon",
    tag: "Placeholder",
    services: "Simple prices, no surprises",
    servicesLink: "Service details →",
    meta: "20 minutes · 5 edited photos",
    prefix: "",
  },
  es: {
    work: "Algunas favoritas",
    workLink: "Portafolio completo →",
    soon: "Fotos próximamente",
    tag: "Pendiente",
    services: "Precios claros, sin sorpresas",
    servicesLink: "Detalles de los servicios →",
    meta: "20 minutos · 5 fotos editadas",
    prefix: "/es",
  },
} as const;

async function renderHomePage(locale: Locale) {
  const page = await HomePage({ params: Promise.resolve({ locale }) });
  return renderInLocale(locale, page);
}

/** The home page with these services in the repositories. */
async function renderWithServices(
  locale: Locale,
  services: readonly Service[],
) {
  await setCatalogContent({ services });
  return renderHomePage(locale);
}

/** The home page with the given portfolio reader's photos. */
async function renderHome(locale: Locale, photos: readonly PortfolioPhoto[]) {
  const portfolio = createPortfolioMock(photos);
  const ui = (
    <Home
      text={await loadHomeText(locale)}
      photos={await portfolio.featuredPhotos()}
      services={LAUNCH_SERVICES}
      areaStatement={launchStudio.serviceArea.statement}
    />
  );
  return renderInLocale(locale, ui);
}

function region(container: HTMLElement, name: string): HTMLElement {
  return within(container).getByRole("region", { name });
}

function serviceNames(section: HTMLElement): string[] {
  return within(section)
    .getAllByRole("listitem")
    .map((card) => card.querySelector("h3")?.textContent ?? "");
}

const launchService = LAUNCH_SERVICES[0];
if (launchService === undefined) {
  throw new Error("the launch catalog has at least one service");
}

const extra: Service = {
  ...launchService,
  id: "pack-walk",
  name: { en: "Pack walk", es: "Paseo en manada" },
  sortOrder: 0,
  priceCents: 12550,
  sessionMinutes: 30,
  photoCount: 1,
  active: true,
};

describe("F-06 home page, Our work", () => {
  it.each(locales)(
    "F-06 AC-007 shows in %s the 6 photos of the portfolio reader in its order, with alt, width and height",
    async (locale) => {
      const { container } = await renderHomePage(locale);
      const images = within(region(container, texts[locale].work)).getAllByRole(
        "img",
      );
      expect(images).toHaveLength(FEATURED_PHOTOS.length);
      expect(images.map((image) => image.getAttribute("alt"))).toEqual(
        FEATURED_PHOTOS.map((photo) => photo.description[locale]),
      );
      images.forEach((image, index) => {
        const photo = FEATURED_PHOTOS[index];
        expect(image.getAttribute("width")).toBe(String(photo?.width));
        expect(image.getAttribute("height")).toBe(String(photo?.height));
        expect(decodeURIComponent(image.getAttribute("src") ?? "")).toContain(
          photo?.imagePath,
        );
      });
    },
  );

  it.each(locales)(
    "F-06 AC-007 links Our work in %s to the portfolio page of the current language",
    async (locale) => {
      const { container } = await renderHomePage(locale);
      const section = region(container, texts[locale].work);
      expect(
        within(section)
          .getByRole("link", { name: texts[locale].workLink })
          .getAttribute("href"),
      ).toBe(`${texts[locale].prefix}/portfolio`);
    },
  );

  it("F-06 AC-007 follows the reader's order, whatever it is", async () => {
    const reversed = [...FEATURED_PHOTOS].reverse().slice(0, 3);
    const { container } = await renderHome("en", reversed);
    const images = within(region(container, texts.en.work)).getAllByRole("img");
    expect(images.map((image) => image.getAttribute("alt"))).toEqual(
      reversed.map((photo) => photo.description.en),
    );
  });

  it.each(locales)(
    "F-06 AC-007 with no photos shows in %s the labelled placeholder and the link, and no image",
    async (locale) => {
      const { container } = await renderHome(locale, []);
      const section = region(container, texts[locale].work);
      expect(within(section).queryAllByRole("img")).toHaveLength(0);
      expect(section.querySelectorAll("img")).toHaveLength(0);
      expect(within(section).getByText(texts[locale].tag)).toBeTruthy();
      expect(within(section).getByText(texts[locale].soon)).toBeTruthy();
      expect(
        within(section)
          .getByRole("link", { name: texts[locale].workLink })
          .getAttribute("href"),
      ).toBe(`${texts[locale].prefix}/portfolio`);
    },
  );
});

describe("F-06 home page, Services", () => {
  it.each(locales)(
    "F-06 AC-008 lists in %s every active service of the repository in its order with name, price, minutes and photos",
    async (locale) => {
      const { container } = await renderHomePage(locale);
      const section = region(container, texts[locale].services);
      const active = LAUNCH_SERVICES.filter((service) => service.active);
      expect(serviceNames(section)).toEqual(
        active.map((service) => service.name[locale]),
      );
      const cards = within(section).getAllByRole("listitem");
      cards.forEach((card, index) => {
        const service = active[index];
        expect(card.textContent).toContain(formatUsd(service?.priceCents ?? 0));
        expect(card.textContent).toMatch(
          new RegExp(
            locale === "en"
              ? `${service?.sessionMinutes} minutes · ${service?.photoCount} edited photos?`
              : `${service?.sessionMinutes} minutos · ${service?.photoCount} fotos? editadas?`,
          ),
        );
      });
      expect(within(section).getByText(texts[locale].meta)).toBeTruthy();
      expect(
        within(section)
          .getByRole("link", { name: texts[locale].servicesLink })
          .getAttribute("href"),
      ).toBe(`${texts[locale].prefix}/services`);
    },
  );

  it.each(locales)(
    "F-07 AC-015 F-06 AC-008 a service added to the repository appears in %s in its place, with no change to the page",
    async (locale) => {
      const { container } = await renderWithServices(locale, [
        ...LAUNCH_SERVICES,
        extra,
      ]);
      const section = region(container, texts[locale].services);
      const names = serviceNames(section);
      expect(names[0]).toBe(extra.name[locale]);
      expect(names).toHaveLength(
        LAUNCH_SERVICES.filter((service) => service.active).length + 1,
      );
      const card = within(section).getAllByRole("listitem")[0];
      expect(card?.textContent).toContain("$125.50");
      expect(card?.textContent).toContain(
        locale === "en"
          ? "30 minutes · 1 edited photo"
          : "30 minutos · 1 foto editada",
      );
    },
  );

  it.each(locales)(
    "F-07 AC-015 F-06 AC-008 a service removed from the repository or made inactive disappears in %s",
    async (locale) => {
      const [first, second, ...rest] = LAUNCH_SERVICES;
      if (first === undefined || second === undefined) {
        throw new Error("the launch catalog has at least two services");
      }
      const { container } = await renderWithServices(locale, [
        { ...second, active: false },
        ...rest,
      ]);
      const names = serviceNames(region(container, texts[locale].services));
      expect(names).not.toContain(first.name[locale]);
      expect(names).not.toContain(second.name[locale]);
      expect(names).toEqual(
        rest
          .filter((service) => service.active)
          .map((service) => service.name[locale]),
      );
    },
  );
});
