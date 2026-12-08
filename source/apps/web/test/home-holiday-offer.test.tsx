import { cleanup, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import HomePage, { generateMetadata } from "../app/[locale]/page";
import { setHolidayContent, setLaunchContent } from "./content-helpers";
import { renderInLocale } from "./intl-helpers";

vi.mock(
  "next-intl/server",
  async () => (await import("./intl-helpers")).intlServer,
);

// The offer is read for the day the test fixes, never the wall clock.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-07T18:00:00.000Z"));
});

afterEach(async () => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  cleanup();
  await setLaunchContent();
});

const offered = [
  {
    id: "a",
    date: "2026-12-12",
    published: true,
    windows: [
      { startTime: "10:00", endTime: "10:30" },
      { startTime: "11:00", endTime: "11:45" },
    ],
  },
  { id: "b", date: "2026-12-13", published: false },
  { id: "c", date: "2026-12-01", published: true },
];

async function renderPage(locale: string) {
  const page = await HomePage({ params: Promise.resolve({ locale }) });
  return renderInLocale(locale, page);
}

describe("F-12 home page holiday band", () => {
  it.each(["en", "es"] as const)(
    "F-12 AC-020 puts the band between the intro and Our work in %s, with only the published dates not yet past",
    async (locale) => {
      await setHolidayContent(offered);
      const { container } = await renderPage(locale);
      const band = container.querySelector(
        "section[aria-labelledby='holiday-offer-heading']",
      ) as HTMLElement;
      expect(band).not.toBeNull();
      expect(band.previousElementSibling?.tagName).toBe("SECTION");
      expect(band.nextElementSibling?.tagName).toBe("SECTION");
      expect(
        container.querySelectorAll("section[aria-labelledby]").length,
      ).toBe(6);
      expect(within(band).getAllByRole("listitem").length).toBe(1);
      expect(band.textContent).toMatch(
        locale === "en"
          ? /10:00 AM – 10:30 AM, 11:00 AM – 11:45 AM/
          : /10:00 – 10:30, 11:00 – 11:45/,
      );
      expect(band.textContent).not.toMatch(/\b13\b|\b1 de/);
      const href = within(band).getByRole("link").getAttribute("href");
      expect(href).toBe(locale === "en" ? "/book" : "/es/book");
    },
  );

  it("F-12 AC-020 renders no band when there is no offer", async () => {
    await setHolidayContent([
      { id: "b", date: "2026-12-13", published: false },
    ]);
    const { container } = await renderPage("en");
    expect(container.querySelector("#holiday-offer-heading")).toBeNull();
    expect(container.querySelectorAll("section[aria-labelledby]").length).toBe(
      5,
    );
  });

  it("F-12 AC-022 renders the page without the band and without an error when the dates cannot be read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    await setHolidayContent([], true);
    const { container } = await renderPage("en");
    expect(container.querySelector("#holiday-offer-heading")).toBeNull();
    expect(container.querySelector("h1")).not.toBeNull();
    expect(container.querySelectorAll("section[aria-labelledby]").length).toBe(
      5,
    );
    expect(container.textContent).not.toMatch(/error/i);
  });
});

describe("F-12 home page structured data and title", () => {
  const jsonLd = (container: HTMLElement) =>
    container.querySelector("script[type='application/ld+json']")?.textContent;

  it.each(["en", "es"] as const)(
    "F-12 AC-022 the band adds nothing to the JSON-LD, title or description in %s",
    async (locale) => {
      await setHolidayContent([]);
      const without = await renderPage(locale);
      const metaWithout = await generateMetadata({
        params: Promise.resolve({ locale }),
      });
      const ldWithout = jsonLd(without.container);
      cleanup();

      await setHolidayContent(offered);
      const withOffer = await renderPage(locale);
      const metaWith = await generateMetadata({
        params: Promise.resolve({ locale }),
      });

      expect(
        withOffer.container.querySelector("#holiday-offer-heading"),
      ).not.toBeNull();
      expect(ldWithout).toBeTruthy();
      expect(jsonLd(withOffer.container)).toBe(ldWithout);
      expect(metaWith.title).toEqual(metaWithout.title);
      expect(metaWith.description).toEqual(metaWithout.description);
    },
  );
});
