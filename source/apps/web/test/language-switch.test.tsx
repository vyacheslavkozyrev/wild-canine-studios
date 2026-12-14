import { cleanup, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageSwitch } from "../components/language-switch/language-switch";
import { sitePages } from "../site/pages";
import { renderInLocale } from "./intl-helpers";

const navigation = vi.hoisted(() => ({ pathname: "/", search: "" }));

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  usePathname: () => navigation.pathname,
  useSearchParams: () => new URLSearchParams(navigation.search),
}));

beforeEach(() => {
  navigation.pathname = "/";
  navigation.search = "";
});

afterEach(cleanup);

const texts = {
  en: { label: "Language", other: "es", otherName: "Español" },
  es: { label: "Idioma", other: "en", otherName: "English" },
} as const;

type Locale = keyof typeof texts;
const locales = ["en", "es"] as const;

/** The address the browser shows for an English page path in a language. */
function address(locale: Locale, path: string): string {
  if (locale === "en") return path;
  return path === "/" ? "/es" : `/es${path}`;
}

function renderSwitch(locale: Locale, pathname: string, search = "") {
  navigation.pathname = pathname;
  navigation.search = search;
  renderInLocale(locale, <LanguageSwitch />);
  return screen.getByRole("group", { name: texts[locale].label });
}

describe("F-05 language switch", () => {
  describe.each(locales)("in %s", (locale) => {
    const text = texts[locale];

    it(`F-05 AC-019 shows EN and ES in the "${text.label}" group, the current one marked and not a link`, () => {
      const group = renderSwitch(locale, address(locale, "/services"));
      expect(group.textContent).toBe("ENES");
      const current = within(group).getByText(locale.toUpperCase());
      expect(current.getAttribute("aria-current")).toBe("true");
      expect(current.closest("a")).toBeNull();
      const links = within(group).getAllByRole("link");
      expect(links).toHaveLength(1);
      const other = within(group).getByRole("link", { name: text.otherName });
      expect(other.textContent).toBe(text.other.toUpperCase());
      expect(other.getAttribute("hreflang")).toBe(text.other);
      expect(other.getAttribute("lang")).toBe(text.other);
      expect(other.hasAttribute("aria-current")).toBe(false);
    });

    it.each(sitePages.map((page) => [page.path]))(
      `F-05 AC-020 from ${locale} on %s leads to the same page in ${text.other}`,
      (path) => {
        const group = renderSwitch(locale, address(locale, path));
        expect(
          within(group)
            .getByRole("link", { name: text.otherName })
            .getAttribute("href"),
        ).toBe(address(text.other, path));
      },
    );

    it.each(sitePages.map((page) => [page.path]))(
      `F-05 AC-020 from ${locale} on %s keeps the query string`,
      (path) => {
        const group = renderSwitch(
          locale,
          address(locale, path),
          "?tag=dogs&tag=cats&q=a%20b",
        );
        expect(
          within(group)
            .getByRole("link", { name: text.otherName })
            .getAttribute("href"),
        ).toBe(`${address(text.other, path)}?tag=dogs&tag=cats&q=a+b`);
      },
    );

    it(`F-05 AC-020 from ${locale} on a not-found address leads to the home page in ${text.other}`, () => {
      const group = renderSwitch(
        locale,
        address(locale, "/no-such-page"),
        "?q=1",
      );
      expect(
        within(group)
          .getByRole("link", { name: text.otherName })
          .getAttribute("href"),
      ).toBe(address(text.other, "/"));
    });
  });

  it.each([
    ["en", "/gallery/tok-1", "/es/gallery/tok-1"],
    ["es", "/es/gallery/tok-1", "/gallery/tok-1"],
  ] as const)(
    "F-18 AC-018 from %s a gallery address keeps the link token in the other language",
    (locale, from, to) => {
      const group = renderSwitch(locale, from);
      expect(within(group).getByRole("link").getAttribute("href")).toBe(to);
    },
  );

  it("F-05 AC-020 never links to an /en address, which only redirects", () => {
    const group = renderSwitch("es", "/es/policies/privacy");
    expect(
      within(group).getByRole("link", { name: "English" }).getAttribute("href"),
    ).toBe("/policies/privacy");
  });
});
