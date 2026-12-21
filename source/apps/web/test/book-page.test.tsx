import { cleanup, screen } from "@testing-library/react";
import { LAUNCH_SERVICES } from "@wcs/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import BookPage, { dynamic, generateMetadata } from "../app/[locale]/book/page";
import { setContentRepositories } from "../site/content";
import { formatUsd } from "../site/format";
import { messageAt, renderInLocale } from "./intl-helpers";
import {
  failingRead,
  setCatalogContent,
  setLaunchContent,
} from "./content-helpers";

vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh: () => undefined }),
}));

vi.mock(
  "next-intl/server",
  async () => (await import("./intl-helpers")).intlServer,
);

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

const locales = ["en", "es"] as const;

async function renderBook(locale: string, service?: string) {
  const params = Promise.resolve({ locale });
  const searchParams = Promise.resolve(
    service === undefined ? {} : { service },
  );
  return renderInLocale(locale, await BookPage({ params, searchParams }));
}

const active = LAUNCH_SERVICES.filter((s) => s.active).sort(
  (a, b) => a.sortOrder - b.sortOrder,
);

/** The service choices; the release choices are radios too (F-15). */
const serviceRadios = () =>
  screen
    .getAllByRole("radio")
    .filter((radio) => radio.getAttribute("name") === "service");

describe("F-14 the booking page", () => {
  it("F-14 AC-001 is rendered on every request, as it reads ?service= (the production build answered 500 otherwise)", () => {
    expect(dynamic).toBe("force-dynamic");
  });

  it.each(locales)(
    "F-14 AC-001 %s: the heading, intro and page title come from the message files",
    async (locale) => {
      await renderBook(locale);
      expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
        String(messageAt(locale, "Booking.title")),
      );
      expect(
        screen.getByText(String(messageAt(locale, "Booking.intro"))),
      ).toBeTruthy();
      const title = (
        await generateMetadata({
          params: Promise.resolve({ locale }),
        })
      ).title;
      expect(title).toBe(
        `${String(messageAt(locale, "Pages.book"))} — Wild Canine Studios`,
      );
    },
  );

  it.each(locales)(
    "F-14 AC-002 %s: the services are listed with name and price in the page language and the sort order",
    async (locale) => {
      await renderBook(locale);
      const radios = serviceRadios();
      expect(radios.map((r) => r.getAttribute("value"))).toEqual(
        active.map((s) => s.id),
      );
      expect(radios.map((r) => r.closest("label")?.textContent)).toEqual(
        active.map((s) => `${s.name[locale]} · ${formatUsd(s.priceCents)}`),
      );
    },
  );

  it("F-14 AC-002 an inactive service is not offered and a new one appears in its place", async () => {
    const [first, second, third] = LAUNCH_SERVICES;
    if (first === undefined || second === undefined || third === undefined) {
      throw new Error("the launch has three services");
    }
    await setCatalogContent({
      services: [first, { ...second, active: false }, third],
    });
    await renderBook("en");
    expect(serviceRadios().map((r) => r.getAttribute("value"))).toEqual([
      first.id,
      third.id,
    ]);
  });

  it("F-14 AC-003 ?service=<id> preselects that active service", async () => {
    await renderBook("en", "gotcha-day");
    const checked = screen
      .getAllByRole("radio")
      .filter((r) => (r as HTMLInputElement).checked);
    expect(checked.map((r) => r.getAttribute("value"))).toEqual(["gotcha-day"]);
  });

  it.each(["unknown", "holiday-mini"])(
    "F-14 AC-003 ?service=%s is ignored when it is not an active service",
    async (id) => {
      const [, second, third] = LAUNCH_SERVICES;
      if (second === undefined || third === undefined)
        throw new Error("services");
      await setCatalogContent({ services: [second, third] });
      await renderBook("en", id);
      expect(
        screen
          .getAllByRole("radio")
          .filter((r) => (r as HTMLInputElement).checked),
      ).toEqual([]);
    },
  );

  it.each(locales)(
    "F-14 AC-004 %s: an unreadable database shows the error with Try again, the studio email and no form",
    async (locale) => {
      const launch = await setLaunchContent();
      setContentRepositories({
        ...launch,
        ...failingRead("services", "unavailable"),
      });
      await renderBook(locale, "standard");
      expect(screen.getByRole("alert").textContent).toContain(
        String(messageAt(locale, "Booking.unavailableTitle")),
      );
      const retry = screen.getByRole("link", {
        name: String(messageAt(locale, "Booking.retry")),
      });
      expect(retry.getAttribute("href")).toBe(
        `${locale === "es" ? "/es" : ""}/book?service=standard`,
      );
      expect(
        screen
          .getByRole("link", { name: "info@wildcaninestudios.com" })
          .getAttribute("href"),
      ).toBe("mailto:info@wildcaninestudios.com");
      expect(document.querySelector("form")).toBeNull();
      expect(screen.queryAllByRole("radio")).toEqual([]);
    },
  );
});
