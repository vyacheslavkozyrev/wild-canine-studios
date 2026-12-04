import { cleanup, screen, within } from "@testing-library/react";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import GlobalNotFound, { generateMetadata } from "../app/global-not-found";
import { dynamicParams, generateStaticParams } from "../app/[locale]/layout";
import LocaleNotFound from "../app/[locale]/not-found";
import { renderInLocale } from "./intl-helpers";

const navigation = vi.hoisted(() => ({ pathname: "/" }));
// The language next-intl resolves for the request (from the proxy's header).
const request = vi.hoisted(() => ({ locale: "en" }));

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  usePathname: () => navigation.pathname,
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("next-intl/server", async () => ({
  ...(await import("./intl-helpers")).intlServer,
  getLocale: () => Promise.resolve(request.locale),
}));

afterEach(cleanup);

const texts = {
  en: {
    tag: "Error 404",
    title: "Page not found",
    text: "The address you opened does not exist or is no longer available.",
    homeLink: "Back to the home page",
    home: "/",
  },
  es: {
    tag: "Error 404",
    title: "Página no encontrada",
    text: "La dirección que abrió no existe o ya no está disponible.",
    homeLink: "Volver al inicio",
    home: "/es",
  },
} as const;

const locales = ["en", "es"] as const;

function childrenOf(element: unknown): ReactNode {
  if (!isValidElement(element)) throw new Error("Not an element");
  return (element as ReactElement<{ children: ReactNode }>).props.children;
}

function childOf(element: unknown): ReactElement {
  const child = childrenOf(element);
  if (!isValidElement(child)) throw new Error("Not a single child");
  return child;
}

/** Renders the global not-found page for an address in a language: the locale
 * layout it returns, unwrapped down to the provider's children (`<html>` and
 * `<body>` cannot be rendered into a test container). */
async function renderGlobalNotFound(locale: "en" | "es", pathname: string) {
  request.locale = locale;
  navigation.pathname = pathname;
  const frame = await GlobalNotFound();
  const { type: Layout, props } = frame as ReactElement<{
    children: ReactNode;
    params: Promise<{ locale: string }>;
  }>;
  if (typeof Layout !== "function") throw new Error("Not a component");
  const html: unknown = await (
    Layout as (p: typeof props) => Promise<ReactElement>
  )(props);
  if (!isValidElement(html)) throw new Error("Not an element");
  const lang = (html as ReactElement<{ lang?: string }>).props.lang;
  const provider = childOf(childOf(html));
  renderInLocale(locale, childrenOf(provider));
  return lang;
}

describe("F-05 not-found page", () => {
  it("F-05 AC-022 only en and es match the locale segment, so other addresses get the global 404 page", () => {
    // `dynamicParams = false`: `/missing.png` or `/de/x` match no route and
    // Next.js serves `app/global-not-found.tsx`, server-rendered.
    expect(dynamicParams).toBe(false);
    expect(generateStaticParams()).toEqual([
      { locale: "en" },
      { locale: "es" },
    ]);
  });

  describe.each(locales)("in %s", (locale) => {
    const text = texts[locale];

    it(`F-05 AC-022 shows the 404 texts in ${locale}`, () => {
      renderInLocale(locale, <LocaleNotFound />);
      expect(screen.getByText(text.tag)).toBeTruthy();
      expect(
        screen.getByRole("heading", { level: 1, name: text.title }),
      ).toBeTruthy();
      expect(screen.getByText(text.text)).toBeTruthy();
    });

    it(`F-05 AC-022 links to the ${locale} home page`, () => {
      renderInLocale(locale, <LocaleNotFound />);
      const link = screen.getByRole("link", { name: text.homeLink });
      expect(link.getAttribute("href")).toBe(text.home);
    });
  });

  it.each([
    ["en", "/no-existe"],
    ["es", "/es/no-existe"],
    ["en", "/missing.png"],
  ] as const)(
    "F-05 AC-022 an address that is not a page gets the page inside the frame in its language (%s, %s)",
    async (locale, pathname) => {
      const text = texts[locale];
      const lang = await renderGlobalNotFound(locale, pathname);
      expect(lang).toBe(locale);
      const main = screen.getByRole("main");
      expect(
        within(main).getByRole("heading", { level: 1, name: text.title }),
      ).toBeTruthy();
      expect(
        within(main)
          .getByRole("link", { name: text.homeLink })
          .getAttribute("href"),
      ).toBe(text.home);
      expect(screen.getByRole("banner")).toBeTruthy();
      expect(screen.getByRole("contentinfo")).toBeTruthy();
    },
  );

  it.each([
    ["en", "Page not found — Wild Canine Studios"],
    ["es", "Página no encontrada — Wild Canine Studios"],
  ] as const)(
    "F-05 AC-022 the document title of the page in %s",
    async (locale, title) => {
      request.locale = locale;
      expect((await generateMetadata()).title).toBe(title);
    },
  );
});
