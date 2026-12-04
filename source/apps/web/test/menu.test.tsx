import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Header } from "../components/header/header";
import styles from "../components/header/header.module.css";
import { navigationPages } from "../site/pages";
import { messagesFor, renderInLocale } from "./intl-helpers";

const navigation = vi.hoisted(() => ({ pathname: "/services" }));

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  usePathname: () => navigation.pathname,
  useSearchParams: () => new URLSearchParams(),
}));

beforeEach(() => {
  navigation.pathname = "/services";
});

afterEach(cleanup);

const texts = {
  en: {
    menu: "Menu",
    close: "Close",
    main: "Main",
    home: "Wild Canine Studios, home",
    book: "Book a session",
    other: "Español",
    prefix: "",
  },
  es: {
    menu: "Menú",
    close: "Cerrar",
    main: "Principal",
    home: "Wild Canine Studios, inicio",
    book: "Reservar sesión",
    other: "English",
    prefix: "/es",
  },
} as const;

const locales = ["en", "es"] as const;
type Locale = (typeof locales)[number];

function renderHeader(locale: Locale) {
  navigation.pathname = `${texts[locale].prefix}/services`;
  return renderInLocale(locale, <Header />);
}

function menuButton(locale: Locale): HTMLElement {
  return screen.getByRole("button", { name: texts[locale].menu });
}

/** The element the menu shows and hides: the navigation's parent. */
function panelOf(locale: Locale): HTMLElement {
  const nav = screen.getByRole("navigation", { name: texts[locale].main });
  const panel = nav.parentElement;
  if (panel === null) throw new Error("The navigation has no parent");
  return panel;
}

/** A class of the header's CSS Module (stable names under Vitest). */
function className(key: "open" | "backdrop"): string {
  const name = styles[key];
  if (name === undefined) throw new Error(`No class ${key}`);
  return name;
}

function isOpen(panel: HTMLElement): boolean {
  return panel.classList.contains(className("open"));
}

function backdrop(container: HTMLElement): Element | null {
  return container.querySelector(`.${className("backdrop")}`);
}

describe("F-05 phone and tablet menu", () => {
  describe.each(locales)("in %s", (locale) => {
    const text = texts[locale];

    it(`F-05 AC-010 "${text.menu}" starts closed, names the navigation and hides it with "${text.book}"`, () => {
      const { container } = renderHeader(locale);
      const button = menuButton(locale);
      expect(button.getAttribute("type")).toBe("button");
      expect(button.getAttribute("aria-expanded")).toBe("false");
      const nav = screen.getByRole("navigation", { name: text.main });
      expect(button.getAttribute("aria-controls")).toBe(nav.id);
      expect(nav.id).not.toBe("");
      const panel = panelOf(locale);
      expect(isOpen(panel)).toBe(false);
      expect(within(panel).getByRole("link", { name: text.book })).toBeTruthy();
      expect(backdrop(container)).toBeNull();
    });

    it(`F-05 AC-010 "${text.menu}" opens the menu as "${text.close}" and closes it again`, () => {
      const { container } = renderHeader(locale);
      const button = menuButton(locale);
      fireEvent.click(button);
      expect(button.getAttribute("aria-expanded")).toBe("true");
      expect(button.textContent).toBe(text.close);
      expect(isOpen(panelOf(locale))).toBe(true);
      expect(backdrop(container)).not.toBeNull();

      fireEvent.click(button);
      expect(button.getAttribute("aria-expanded")).toBe("false");
      expect(button.textContent).toBe(text.menu);
      expect(isOpen(panelOf(locale))).toBe(false);
      expect(backdrop(container)).toBeNull();
    });

    it("F-05 AC-011 Escape closes the open menu and returns focus to the button", () => {
      renderHeader(locale);
      const button = menuButton(locale);
      fireEvent.click(button);
      const firstLink = within(panelOf(locale)).getAllByRole("link")[0];
      firstLink?.focus();
      expect(document.activeElement).toBe(firstLink);

      fireEvent.keyDown(document, { key: "Escape" });
      expect(button.getAttribute("aria-expanded")).toBe("false");
      expect(isOpen(panelOf(locale))).toBe(false);
      expect(document.activeElement).toBe(button);
    });

    it("F-05 AC-011 another key leaves the menu open", () => {
      renderHeader(locale);
      const button = menuButton(locale);
      fireEvent.click(button);
      fireEvent.keyDown(document, { key: "Enter" });
      expect(button.getAttribute("aria-expanded")).toBe("true");
    });

    it("F-05 AC-011 a tap on the dimmed page closes the menu and returns focus to the button", () => {
      const { container } = renderHeader(locale);
      const button = menuButton(locale);
      fireEvent.click(button);
      const dimmed = backdrop(container);
      if (dimmed === null) throw new Error("The page is not dimmed");

      fireEvent.click(dimmed);
      expect(button.getAttribute("aria-expanded")).toBe("false");
      expect(isOpen(panelOf(locale))).toBe(false);
      expect(backdrop(container)).toBeNull();
      expect(document.activeElement).toBe(button);
    });

    it.each([...navigationPages.map((page): string => page.id), "book"])(
      "F-05 AC-011 following the %s link of the menu closes it",
      (id) => {
        renderHeader(locale);
        const button = menuButton(locale);
        fireEvent.click(button);
        const href = `${text.prefix}/${id}`;
        const link = within(panelOf(locale))
          .getAllByRole("link")
          .find((candidate) => candidate.getAttribute("href") === href);
        if (link === undefined) throw new Error(`No menu link to ${href}`);

        // jsdom cannot load another document; the menu only needs the click.
        link.addEventListener("click", (event) => event.preventDefault());
        fireEvent.click(link);
        expect(button.getAttribute("aria-expanded")).toBe("false");
        expect(isOpen(panelOf(locale))).toBe(false);
      },
    );

    it("F-05 AC-012 every header and menu link is in the server-rendered HTML with the menu closed", () => {
      const html = renderToString(
        <NextIntlClientProvider locale={locale} messages={messagesFor(locale)}>
          <Header />
        </NextIntlClientProvider>,
      );
      expect(html).toContain('aria-expanded="false"');
      const hrefs = [...html.matchAll(/<a [^>]*href="([^"]*)"/g)].map(
        (match) => match[1],
      );
      for (const page of navigationPages) {
        expect(hrefs).toContain(`${text.prefix}${page.path}`);
      }
      expect(hrefs).toContain(`${text.prefix}/book`);
      expect(hrefs).toContain(text.prefix === "" ? "/" : text.prefix);
      expect(hrefs).toContain("#main");
      const otherLanguage = locale === "en" ? "/es/services" : "/services";
      expect(hrefs.filter((href) => href === otherLanguage)).toHaveLength(2);
    });

    it(`F-05 AC-015 below 1024 px the keyboard order is logo, switch, "${text.menu}", the menu links, then "${text.book}"`, () => {
      const { container } = renderHeader(locale);
      const button = menuButton(locale);
      fireEvent.click(button);
      const focusable = [
        ...container.querySelectorAll<HTMLElement>("a[href], button"),
      ];
      const position = (element: HTMLElement) => focusable.indexOf(element);
      const logo = screen.getByRole("link", { name: text.home });
      const phoneSwitch = screen.getAllByRole("link", { name: text.other })[0];
      if (phoneSwitch === undefined) throw new Error("No language switch");
      const menuLinks = within(
        screen.getByRole("navigation", { name: text.main }),
      ).getAllByRole("link");
      const book = screen.getByRole("link", { name: text.book });

      expect(position(logo)).toBeLessThan(position(phoneSwitch));
      expect(position(phoneSwitch)).toBeLessThan(position(button));
      expect(position(button)).toBe(position(phoneSwitch) + 1);
      expect(menuLinks.map(position)).toEqual(
        menuLinks.map((_, index) => position(button) + 1 + index),
      );
      expect(position(book)).toBeGreaterThan(
        position(menuLinks[menuLinks.length - 1] ?? button),
      );
    });
  });
});
