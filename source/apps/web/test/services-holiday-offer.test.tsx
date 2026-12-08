import { cleanup, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ServicesPage from "../app/[locale]/services/page";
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
  const page = await ServicesPage({ params: Promise.resolve({ locale }) });
  return renderInLocale(locale, page);
}

describe("F-12 services page holiday band", () => {
  it.each(["en", "es"] as const)(
    "F-12 AC-021 shows the band above the service cards in %s",
    async (locale) => {
      await setHolidayContent(offered);
      const { container } = await renderPage(locale);
      const band = container.querySelector(
        "section[aria-labelledby='holiday-offer-heading']",
      );
      expect(band).not.toBeNull();
      expect(within(band as HTMLElement).getAllByRole("listitem").length).toBe(
        1,
      );
      expect((band as HTMLElement).textContent).toMatch(
        locale === "en"
          ? /10:00 AM – 10:30 AM, 11:00 AM – 11:45 AM/
          : /10:00 – 10:30, 11:00 – 11:45/,
      );
      const firstCard = container.querySelector("li h2") as Element;
      expect(
        (band as HTMLElement).compareDocumentPosition(firstCard) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    },
  );

  it("F-12 AC-021 shows nothing extra without an offer", async () => {
    await setHolidayContent([{ id: "c", date: "2026-12-01", published: true }]);
    const { container } = await renderPage("en");
    expect(container.querySelector("#holiday-offer-heading")).toBeNull();
  });

  it("F-12 AC-022 renders the page without the band and without an error when the dates cannot be read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    await setHolidayContent([], true);
    const { container } = await renderPage("en");
    expect(container.querySelector("#holiday-offer-heading")).toBeNull();
    expect(container.querySelector("h1")).not.toBeNull();
  });
});
