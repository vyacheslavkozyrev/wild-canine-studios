import { cleanup } from "@testing-library/react";
import { STUDIO } from "@wcs/core";
import { SEED_CONTENT_DIR } from "@wcs/server";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadContent } from "../content/load";
import { renderMarkdown } from "../content/render";
import { catalogValues } from "../site/catalog-values";
import { sitePages } from "../site/pages";
import { addressOf, renderInFrame, routeOf } from "./frame-helpers";
import { messageAt } from "./intl-helpers";

// The links inside the content files (F-06 AC-031): each leads to a page of
// the same language (an English file to `/…`, a Spanish file to `/es/…`), to
// a `mailto:` of the studio email, or to an anchor on such a page.

const navigation = vi.hoisted(() => ({ pathname: "/" }));

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  usePathname: () => navigation.pathname,
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("next-intl/server", async () => ({
  ...(await import("./intl-helpers")).intlServer,
}));

afterEach(cleanup);

const locales = ["en", "es"] as const;
type Locale = (typeof locales)[number];

/** The addresses of the site's pages in a language, each answered by a
 * route of the D1 list. */
function addressesOf(locale: Locale): Map<string, (typeof sitePages)[number]> {
  return new Map(sitePages.map((page) => [addressOf(page, locale), page]));
}

/** The `id`s on a page of a language, as the visitor gets it (frame
 * included); read once per page. */
const anchorsByAddress = new Map<string, Promise<Set<string>>>();

function anchorsOf(locale: Locale, address: string): Promise<Set<string>> {
  const key = `${locale} ${address}`;
  const known = anchorsByAddress.get(key);
  if (known !== undefined) return known;
  const page = addressesOf(locale).get(address);
  if (page === undefined) return Promise.resolve(new Set());
  const anchors = (async () => {
    navigation.pathname = address;
    const { container } = await renderInFrame(
      locale,
      await routeOf(page, locale).render(),
    );
    const ids = new Set(
      [...container.querySelectorAll("[id]")].map((element) => element.id),
    );
    cleanup();
    return ids;
  })();
  anchorsByAddress.set(key, anchors);
  return anchors;
}

/** Why a link of a content file of a language is not allowed, or `undefined`
 * when it leads to a page of the language, the studio email or an anchor on
 * such a page. */
async function linkProblem(
  locale: Locale,
  href: string,
): Promise<string | undefined> {
  if (href.startsWith("mailto:")) {
    return href === `mailto:${STUDIO.email}`
      ? undefined
      : `${href} is not the studio email`;
  }
  if (!href.startsWith("/")) {
    return `${href} is not a page of the site (write the page's address, such as /faq#prepare)`;
  }
  const [address = "", anchor] = href.split("#", 2);
  if (!addressesOf(locale).has(address)) {
    return `${href} is not a page in ${locale === "en" ? "English" : "Spanish"}`;
  }
  if (anchor === undefined) return undefined;
  return (await anchorsOf(locale, address)).has(anchor)
    ? undefined
    : `${href} names no anchor on the page`;
}

const contentDir = SEED_CONTENT_DIR;

function filesOf(locale: Locale): string[] {
  return readdirSync(join(contentDir, locale), {
    recursive: true,
    encoding: "utf8",
  })
    .filter((file) => file.endsWith(".md"))
    .map((file) => file.slice(0, -".md".length).split("\\").join("/"));
}

const values = {
  en: await catalogValues("en"),
  es: await catalogValues("es"),
};

/** The addresses of the links of a content file, as the page renders them. */
function linksOf(locale: Locale, name: string): string[] {
  const root = document.createElement("div");
  root.innerHTML = renderMarkdown(
    loadContent(locale, name, values[locale]).body,
    {
      placeholderTag: String(messageAt(locale, "Prose.placeholderTag")),
      file: `${locale}/${name}.md`,
    },
  );
  return [...root.querySelectorAll("a")].map(
    (link) => link.getAttribute("href") ?? "",
  );
}

describe("F-06 AC-031 the link check", () => {
  it.each([
    ["en", "/contact", undefined],
    ["es", "/es/contact", undefined],
    ["en", "/policies/gallery", undefined],
    ["en", "/faq#prepare", undefined],
    ["es", "/es/faq#prepare", undefined],
    ["en", `mailto:${STUDIO.email}`, undefined],
    ["en", "/es/contact", "/es/contact is not a page in English"],
    ["es", "/contact", "/contact is not a page in Spanish"],
    ["en", "/pricing", "/pricing is not a page in English"],
    ["en", "/faq#nowhere", "/faq#nowhere names no anchor on the page"],
    [
      "en",
      "mailto:someone@example.com",
      "mailto:someone@example.com is not the studio email",
    ],
    [
      "en",
      "https://example.com/",
      "https://example.com/ is not a page of the site (write the page's address, such as /faq#prepare)",
    ],
    [
      "en",
      "#prepare",
      "#prepare is not a page of the site (write the page's address, such as /faq#prepare)",
    ],
  ] as const)(
    "F-06 AC-031 in %s, %s gives %s",
    async (locale, href, expected) => {
      expect(await linkProblem(locale, href)).toBe(expected);
    },
  );
});

const cases = locales.flatMap((locale) =>
  filesOf(locale).map(
    (name) => [`${locale}/${name}.md`, locale, name] as const,
  ),
);

describe("F-06 AC-031 the links of the content files", () => {
  it("F-06 AC-031 the content files hold links to check", () => {
    expect(
      cases.flatMap(([, locale, name]) => linksOf(locale, name)).length,
    ).toBeGreaterThan(0);
  });

  it.each(cases)(
    "F-06 AC-031 every link in %s leads to a page of its language, the studio email or an anchor on such a page",
    async (file, locale, name) => {
      const problems: string[] = [];
      for (const href of linksOf(locale, name)) {
        const problem = await linkProblem(locale, href);
        if (problem !== undefined) problems.push(`${file}: ${problem}`);
      }
      expect(problems).toEqual([]);
    },
  );
});
