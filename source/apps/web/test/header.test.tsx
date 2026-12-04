import { cleanup, screen, within } from "@testing-library/react";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LocaleLayout from "../app/[locale]/layout";
import { Header } from "../components/header/header";
import { navigationPages, sitePages } from "../site/pages";
import { renderInLocale } from "./intl-helpers";

const navigation = vi.hoisted(() => ({ pathname: "/" }));

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  usePathname: () => navigation.pathname,
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock(
  "next-intl/server",
  async () => (await import("./intl-helpers")).intlServer,
);

beforeEach(() => {
  navigation.pathname = "/";
});

afterEach(cleanup);

const texts = {
  en: {
    home: "Wild Canine Studios, home",
    main: "Main",
    language: "Language",
    book: "Book a session",
    skip: "Skip to content",
    links: ["Portfolio", "Services", "About", "Reviews", "FAQ", "Contact"],
  },
  es: {
    home: "Wild Canine Studios, inicio",
    main: "Principal",
    language: "Idioma",
    book: "Reservar sesión",
    skip: "Saltar al contenido",
    links: [
      "Portafolio",
      "Servicios",
      "Acerca de",
      "Reseñas",
      "Preguntas",
      "Contacto",
    ],
  },
} as const;

type Locale = keyof typeof texts;
const locales = ["en", "es"] as const;

/** The address the browser shows for an English page path in a language. */
function address(locale: Locale, path: string): string {
  if (locale === "en") return path;
  return path === "/" ? "/es" : `/es${path}`;
}

function renderHeader(locale: Locale, path: string) {
  navigation.pathname = address(locale, path);
  return renderInLocale(locale, <Header />);
}

/** Renders what the locale layout puts inside the provider: header and main. */
async function renderLayout(locale: Locale) {
  const html: unknown = await LocaleLayout({
    children: <p>Page body</p>,
    params: Promise.resolve({ locale }),
  });
  const body = childOf(html);
  const provider = childOf(body);
  return renderInLocale(locale, childrenOf(provider));
}

function childrenOf(element: unknown): ReactNode {
  if (!isValidElement(element)) throw new Error("Not an element");
  return (element as ReactElement<{ children: ReactNode }>).props.children;
}

function childOf(element: unknown): ReactElement {
  const child = childrenOf(element);
  if (!isValidElement(child)) throw new Error("Not a single child");
  return child;
}

const focusable =
  'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])';

describe("F-05 header", () => {
  describe.each(locales)("in %s", (locale) => {
    const text = texts[locale];

    it.each(sitePages.map((page) => [page.path]))(
      `F-05 AC-001 on %s renders one header with the logo, the "${text.main}" navigation in order, the language switch and "${text.book}"`,
      (path) => {
        renderHeader(locale, path);
        expect(screen.getAllByRole("banner")).toHaveLength(1);
        const banner = screen.getByRole("banner");
        expect(
          within(banner).getByRole("link", { name: text.home }),
        ).toBeTruthy();
        const nav = within(banner).getByRole("navigation", {
          name: text.main,
        });
        expect(
          within(nav)
            .getAllByRole("link")
            .map((link) => link.textContent),
        ).toEqual([...text.links]);
        expect(
          within(banner).getByRole("link", { name: text.book }),
        ).toBeTruthy();
        // One switch for the phone and tablet header, one for the desktop
        // header between the navigation and "Book a session"; CSS shows one.
        const switches = within(banner).getAllByRole("group", {
          name: text.language,
        });
        expect(switches.map((group) => group.textContent)).toEqual([
          "ENES",
          "ENES",
        ]);
        const languageSwitch = switches[1];
        if (languageSwitch === undefined) throw new Error("No desktop switch");
        expect(
          nav.compareDocumentPosition(languageSwitch) &
            Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
        expect(
          languageSwitch.compareDocumentPosition(
            within(banner).getByRole("link", { name: text.book }),
          ) & Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
      },
    );

    it(`F-05 AC-002 every header link points to a page in ${locale}`, () => {
      renderHeader(locale, "/services");
      const banner = screen.getByRole("banner");
      const nav = within(banner).getByRole("navigation", { name: text.main });
      expect(
        within(nav)
          .getAllByRole("link")
          .map((link) => link.getAttribute("href")),
      ).toEqual(navigationPages.map((page) => address(locale, page.path)));
      expect(
        within(banner)
          .getByRole("link", { name: text.book })
          .getAttribute("href"),
      ).toBe(address(locale, "/book"));
      expect(
        within(banner)
          .getByRole("link", { name: text.home })
          .getAttribute("href"),
      ).toBe(address(locale, "/"));
    });

    it.each(navigationPages.map((page, index) => [page.path, index]))(
      "F-05 AC-003 on %s only its own navigation link is current",
      (path, index) => {
        renderHeader(locale, path);
        const nav = screen.getByRole("navigation", { name: text.main });
        expect(
          within(nav)
            .getAllByRole("link")
            .map((link) => link.getAttribute("aria-current")),
        ).toEqual(
          text.links.map((_, position) => (position === index ? "page" : null)),
        );
      },
    );

    it.each(
      sitePages.filter((page) => !page.navigation).map((page) => [page.path]),
    )("F-05 AC-003 on %s no navigation link is current", (path) => {
      renderHeader(locale, path);
      const nav = screen.getByRole("navigation", { name: text.main });
      expect(
        within(nav)
          .getAllByRole("link")
          .filter((link) => link.hasAttribute("aria-current")),
      ).toEqual([]);
    });

    it(`F-05 AC-004 "${text.skip}" is the first focusable element and targets main`, async () => {
      const { container } = await renderLayout(locale);
      const first = container.querySelector(focusable);
      expect(first?.textContent).toBe(text.skip);
      expect(first?.getAttribute("href")).toBe("#main");
      const main = screen.getByRole("main");
      expect(main.id).toBe("main");
      expect(main.getAttribute("tabindex")).toBe("-1");
      main.focus();
      expect(document.activeElement).toBe(main);
      expect(main.textContent).toBe("Page body");
    });

    it("F-05 AC-033 the logo image has the text alternative and the logo link says it leads home", () => {
      renderHeader(locale, "/");
      const logo = screen.getByRole("link", { name: text.home });
      const image = within(logo).getByRole("img");
      expect(image.getAttribute("alt")).toBe("Wild Canine Studios");
      expect(image.getAttribute("src")).toBe("/brand/mark.svg");
    });
  });
});
