import { cleanup, screen } from "@testing-library/react";
import { existsSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import GlobalNotFound from "../app/global-not-found";
import LocaleNotFound from "../app/[locale]/not-found";
import { sitePages } from "../site/pages";
import {
  addressOf,
  renderDocument,
  renderInFrame,
  routeOf,
} from "./frame-helpers";

const navigation = vi.hoisted(() => ({ pathname: "/" }));
// The language next-intl resolves for the request (from the proxy's header).
const request = vi.hoisted(() => ({ locale: "en" }));

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  usePathname: () => navigation.pathname,
  useSearchParams: () => new URLSearchParams("ref=frame"),
}));

vi.mock("next-intl/server", async () => ({
  ...(await import("./intl-helpers")).intlServer,
  getLocale: () => Promise.resolve(request.locale),
}));

afterEach(cleanup);

const locales = ["en", "es"] as const;
type Locale = (typeof locales)[number];

const email = "info@wildcaninestudios.com";
const localeDir = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "app",
  "[locale]",
);

interface PageModule {
  dynamicParams?: boolean;
  generateStaticParams?: () => Record<string, string>[];
}

/**
 * The page file of the app router that answers an address with status 200,
 * or undefined when the address would get the not-found page. It walks
 * `app/[locale]/` as Next.js matches it: a static folder first, then a
 * dynamic `[param]` folder whose page builds that value (`dynamicParams` is
 * false on every dynamic route of the frame).
 */
async function pageFileFor(address: string): Promise<string | undefined> {
  const path = address.split(/[?#]/)[0] ?? "";
  if (!path.startsWith("/") || path.startsWith("//")) return undefined;
  const segments = path.split("/").filter((segment) => segment !== "");
  // English has no prefix, Spanish has `/es` (D2); `/en/…` only redirects.
  if (segments[0] === "en") return undefined;
  if (segments[0] === "es") segments.shift();
  let dir = localeDir;
  for (const segment of segments) {
    const fixed = join(dir, segment);
    if (existsSync(fixed) && statSync(fixed).isDirectory()) {
      dir = fixed;
      continue;
    }
    const dynamic = readdirSync(dir).find((name) => /^\[\w+\]$/.test(name));
    if (dynamic === undefined) return undefined;
    dir = join(dir, dynamic);
    const page = join(dir, "page.tsx");
    if (!existsSync(page)) return undefined;
    const pageModule = (await import(/* @vite-ignore */ page)) as PageModule;
    const param = dynamic.slice(1, -1);
    const built = (pageModule.generateStaticParams?.() ?? []).map(
      (params) => params[param],
    );
    if (pageModule.dynamicParams !== false || !built.includes(segment)) {
      return undefined;
    }
  }
  const page = join(dir, "page.tsx");
  return existsSync(page) ? page : undefined;
}

/** The D1 page an address leads to, or undefined. */
function d1PageAt(address: string) {
  const path = address.split(/[?#]/)[0] ?? "";
  return sitePages.find((page) =>
    locales.some((locale) => addressOf(page, locale) === path),
  );
}

/** Every link of the frame: the skip link, the header (with the menu and
 * the language switch) and the footer. */
function frameLinks(): HTMLAnchorElement[] {
  const header = screen.getByRole("banner");
  const footer = screen.getByRole("contentinfo");
  const skip = header.previousElementSibling;
  if (!(skip instanceof HTMLAnchorElement)) throw new Error("No skip link");
  return [
    skip,
    ...header.querySelectorAll("a"),
    ...footer.querySelectorAll("a"),
  ];
}

/** Checks every frame link of the rendered page; returns the D1 pages the
 * internal links lead to. */
async function expectFrameLinksResolve(locale: Locale) {
  const reached = new Set<string>();
  const links = frameLinks();
  for (const link of links) {
    const href = link.getAttribute("href") ?? "";
    if (href === "#main") {
      expect(document.getElementById("main")?.tagName).toBe("MAIN");
    } else if (href.startsWith("mailto:")) {
      expect(href).toBe(`mailto:${email}`);
    } else {
      expect({ href, page: await pageFileFor(href) }).toEqual({
        href,
        page: expect.stringMatching(/page\.tsx$/) as unknown,
      });
      const page = d1PageAt(href);
      expect({ href, inD1List: page !== undefined }).toEqual({
        href,
        inD1List: true,
      });
      if (page === undefined) continue;
      // The switch leads to the other language; every other link stays.
      const other = link.getAttribute("hreflang");
      expect(href.split("?")[0]).toBe(addressOf(page, other ?? locale));
      reached.add(page.id);
    }
  }
  return reached;
}

const allPageIds = sitePages.map((page) => page.id).sort();

const cases = locales.flatMap((locale) =>
  sitePages.map((page) => [addressOf(page, locale), locale, page] as const),
);

describe("F-05 whole-frame links", () => {
  it.each([
    ["/", true],
    ["/es", true],
    ["/services?ref=frame", true],
    ["/es/policies/privacy", true],
    ["/policies/booking", true],
    ["/missing", false],
    ["/en/services", false],
    ["/policies/refunds", false],
    ["/es/policies/refunds", false],
    ["/policies", false],
    ["https://example.com/", false],
  ] as const)(
    "F-05 AC-025 the route check answers %s with a page: %s",
    async (address, answers) => {
      expect((await pageFileFor(address)) !== undefined).toBe(answers);
    },
  );

  it.each(cases)(
    "F-05 AC-025 every header and footer link of %s (%s) leads to a page of the D1 list",
    async (address, locale, page) => {
      navigation.pathname = address;
      const { lang } = await renderInFrame(
        locale,
        await routeOf(page, locale).render(),
      );
      expect(lang).toBe(locale);
      const reached = await expectFrameLinksResolve(locale);
      expect([...reached].sort()).toEqual(allPageIds);
    },
  );

  it.each([
    ["en", "/no-existe"],
    ["es", "/es/no-existe"],
    ["en", "/missing.png"],
  ] as const)(
    "F-05 AC-025 every header and footer link of the global not-found page (%s, %s) leads to a page of the D1 list",
    async (locale, pathname) => {
      request.locale = locale;
      navigation.pathname = pathname;
      await renderDocument(locale, await GlobalNotFound());
      const reached = await expectFrameLinksResolve(locale);
      expect([...reached].sort()).toEqual(allPageIds);
    },
  );

  it.each(locales)(
    "F-05 AC-025 every link of the locale not-found page in %s, its home link included, leads to a page of the D1 list",
    async (locale) => {
      navigation.pathname = locale === "en" ? "/policies" : "/es/policies";
      await renderInFrame(locale, <LocaleNotFound />);
      const reached = await expectFrameLinksResolve(locale);
      expect([...reached].sort()).toEqual(allPageIds);
      const main = screen.getByRole("main");
      for (const link of main.querySelectorAll("a")) {
        const href = link.getAttribute("href") ?? "";
        expect(await pageFileFor(href)).toBeDefined();
        expect(d1PageAt(href)?.id).toBe("home");
      }
    },
  );
});
