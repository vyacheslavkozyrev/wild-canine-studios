import { cleanup, fireEvent, screen } from "@testing-library/react";
import { SERVICE_AREA, STUDIO } from "@wcs/core";
import { SEED_CONTENT_DIR } from "@wcs/server";
import { createTranslator } from "next-intl";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import GlobalNotFound, {
  generateMetadata as notFoundMetadata,
} from "../app/global-not-found";
import LocaleNotFound from "../app/[locale]/not-found";
import { formatPolicyDate } from "../components/policy/policy-date";
import { loadContent } from "../content/load";
import { renderMarkdown } from "../content/render";
import { catalogValues } from "../site/catalog-values";
import {
  activeServices,
  featuredPhotos,
  publishedPolicyVersion,
} from "../site/content";
import { formatUsd } from "../site/format";
import { policyIds, sitePages } from "../site/pages";
import {
  addressOf,
  renderDocument,
  renderInFrame,
  routeOf,
} from "./frame-helpers";
import { messagesFor, renderInLocale } from "./intl-helpers";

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

const locales = ["en", "es"] as const;
type Locale = (typeof locales)[number];

function flatten(value: unknown, prefix = ""): Map<string, string> {
  const into = new Map<string, string>();
  if (typeof value === "object" && value !== null) {
    for (const [key, inner] of Object.entries(value)) {
      for (const entry of flatten(inner, prefix ? `${prefix}.${key}` : key)) {
        into.set(...entry);
      }
    }
  } else if (typeof value === "string") {
    into.set(prefix, value);
  }
  return into;
}

const messages = {
  en: flatten(messagesFor("en")),
  es: flatten(messagesFor("es")),
};

/**
 * The literal parts of a message: its text without the `{arguments}`, the
 * `<tags>` and the `#` of a plural, with the text of each plural or select
 * branch as parts of their own ("{photos, plural, one {# edited photo} …}"
 * gives "edited photo").
 */
function fragmentsOf(message: string): string[] {
  const parts: string[] = [];
  let current = "";
  const cut = () => {
    if (current.trim() !== "") parts.push(current.trim());
    current = "";
  };
  // Skips to the next "{" or "}" of the same level.
  const header = (at: number) => {
    let index = at;
    while (index < message.length && !"{}".includes(message[index] ?? "")) {
      index++;
    }
    return index;
  };
  // An argument after its "{": a plain `{name}` or a plural or select with
  // its branches; returns the index after its "}".
  const argument = (at: number): number => {
    let index = header(at);
    while (message[index] === "{") {
      index = text(index + 1, true);
      cut();
      index = header(index);
    }
    return index + 1;
  };
  // Text up to the end, or up to the "}" closing a branch.
  const text = (at: number, branch: boolean): number => {
    let index = at;
    while (index < message.length) {
      const char = message[index] ?? "";
      if (char === "}" && branch) return index + 1;
      const tag = /^<\/?\w+>/.exec(message.slice(index))?.[0];
      if (char === "{") {
        cut();
        index = argument(index + 1);
      } else if (tag !== undefined) {
        cut();
        index += tag.length;
      } else if (char === "#" && branch) {
        cut();
        index++;
      } else {
        current += char;
        index++;
      }
    }
    return index;
  };
  text(0, false);
  cut();
  return parts;
}

const values = {
  en: await catalogValues("en"),
  es: await catalogValues("es"),
};

/** The text nodes of a content file of a language (F-06 D4), as the pages
 * render its Markdown, value fields filled. */
function contentTexts(locale: Locale): string[] {
  const folder = join(SEED_CONTENT_DIR, locale);
  const names = readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".md"))
    .map((file) => file.slice(0, -".md".length).split("\\").join("/"));
  return names.flatMap((name) => {
    const root = document.createElement("div");
    root.innerHTML = renderMarkdown(
      loadContent(locale, name, values[locale]).body,
      {
        placeholderTag: messages[locale].get("Prose.placeholderTag") ?? "",
      },
    );
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const texts: string[] = [];
    for (
      let node = walker.nextNode();
      node !== null;
      node = walker.nextNode()
    ) {
      const text = node.textContent?.trim() ?? "";
      if (text !== "") texts.push(text);
    }
    return texts;
  });
}

const services = await activeServices();
const photos = await featuredPhotos();
const policies = (
  await Promise.all(policyIds.map((id) => publishedPolicyVersion(id)))
).filter((policy) => policy !== null);

/**
 * The data a page of a language shows, as the page formats it: the content
 * files (F-06 D4), the services, photos and published policy versions of
 * the repositories (F-07, AC-016) and the studio settings and service area
 * in `core` (D8).
 * The labels around the data come from the message files (F-06 AC-032).
 */
function dataTexts(locale: Locale): string[] {
  return [
    ...contentTexts(locale),
    ...services.flatMap((service) => [
      service.name[locale],
      service.description[locale],
      formatUsd(service.priceCents),
    ]),
    ...photos.map((photo) => photo.description[locale]),
    ...policies.flatMap((policy) => [
      policy.title[locale],
      policy.version,
      formatPolicyDate(policy.updatedAt, locale),
    ]),
    SERVICE_AREA.statement[locale],
    STUDIO.email,
  ];
}

/** The texts a page of a language is made of: the literal parts of its
 * messages and its data. */
function sourcesOf(locale: Locale): string[] {
  return [
    ...new Set([
      ...[...messages[locale].values()].flatMap(fragmentsOf),
      ...dataTexts(locale),
    ]),
  ];
}

const sources = { en: sourcesOf("en"), es: sourcesOf("es") };

/** The English texts a Spanish page must not show: every part of an English
 * message, except the texts that are the same in both languages (the brand
 * name, the email address, "EN" / "ES", "English" / "Español"). */
const englishOnly = [
  ...new Set(
    [...messages.en]
      .filter(([key, value]) => messages.es.get(key) !== value)
      .flatMap(([, value]) => fragmentsOf(value)),
  ),
].filter((text) => !sources.es.includes(text));

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const wordCache = new Map<string, RegExp>();

/** A text as a whole word: not part of a longer word ("Contact" is not in
 * "Contacto"). */
function asWord(text: string): RegExp {
  let pattern = wordCache.get(text);
  if (pattern === undefined) {
    pattern = new RegExp(
      `(?<![\\p{L}\\p{N}])${escape(text)}(?![\\p{L}\\p{N}])`,
      "gu",
    );
    wordCache.set(text, pattern);
  }
  pattern.lastIndex = 0;
  return pattern;
}

/** The English texts found in a text, as whole words. */
function englishIn(text: string): string[] {
  return englishOnly.filter((english) => asWord(english).test(text));
}

/** Whether what is left of a shown text holds nothing written in a
 * component: no letter, and only spaces and the digits and signs the sources
 * themselves hold (a "×" or "→" no message writes is not left over). */
function onlyGlue(rest: string, glue: ReadonlySet<string>): boolean {
  return [...rest].every((char) => /\s/u.test(char) || glue.has(char));
}

/** Whether a shown text is made only of the given sources: once each source
 * found in it as a whole word is taken out (longest first), only spaces,
 * numbers and the punctuation of the sources are left ("25 edited photos ·
 * $95"). */
function madeOf(
  text: string,
  from: readonly string[],
  glue: ReadonlySet<string>,
): boolean {
  let rest = text;
  for (const source of from) {
    if (onlyGlue(rest, glue)) break;
    if (rest.includes(source)) rest = rest.replace(asWord(source), " ");
  }
  return onlyGlue(rest, glue);
}

/** The characters other than letters and spaces in the sources of a
 * language: the digits and signs that may join them. */
function glueOf(from: readonly string[]): Set<string> {
  return new Set([...from.join("")].filter((char) => /[^\p{L}\s]/u.test(char)));
}

/** The sources of a language, longest first, so a whole message is taken out
 * before a shorter text inside it. */
const ordered = {
  en: [...sources.en].sort((a, b) => b.length - a.length),
  es: [...sources.es].sort((a, b) => b.length - a.length),
};

const glue = { en: glueOf(sources.en), es: glueOf(sources.es) };

const namingAttributes = ["aria-label", "alt", "title", "placeholder"];

/** Every visible text (one per text node) and every accessible name written
 * in an attribute, of the whole rendered document. A script's text (the home
 * page's JSON-LD, F-06 AC-037) is data, never shown. */
function shownTexts(): { texts: string[]; names: string[] } {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const texts: string[] = [];
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    if (node.parentElement?.tagName === "SCRIPT") continue;
    const text = node.textContent?.trim() ?? "";
    if (text !== "") texts.push(text);
  }
  const names = [...document.body.querySelectorAll("*")].flatMap((element) =>
    namingAttributes
      .map((name) => element.getAttribute(name))
      .filter((value): value is string => value !== null && value !== ""),
  );
  return { texts, names };
}

/** The shown texts and names of a language that are not made of its
 * messages and its data: a text written in a component. Visible texts and
 * accessible names follow the same rule. */
function writtenInCode(locale: Locale) {
  const { texts, names } = shownTexts();
  const known = new Set(sources[locale]);
  const unexplained = (text: string) =>
    !known.has(text) && !madeOf(text, ordered[locale], glue[locale]);
  return {
    shown: [...texts, ...names],
    texts: texts.filter(unexplained),
    names: names.filter(unexplained),
  };
}

function expectFromMessageFiles(locale: Locale) {
  const { shown, texts, names } = writtenInCode(locale);
  expect({ texts, names }).toEqual({ texts: [], names: [] });
  return shown;
}

function expectNoEnglish(shown: string[]) {
  expect(shown.flatMap(englishIn)).toEqual([]);
}

function openMenu(locale: Locale) {
  fireEvent.click(
    screen.getByRole("button", { name: locale === "en" ? "Menu" : "Menú" }),
  );
}

const cases = locales.flatMap((locale) =>
  sitePages.map((page) => [addressOf(page, locale), locale, page] as const),
);

describe("F-05 F-06 no text written in the code", () => {
  it("F-05 AC-029 the check knows the English texts and finds them as whole words", () => {
    expect(englishOnly).toEqual(
      expect.arrayContaining([
        "Skip to content",
        "Menu",
        "Close",
        "Contact",
        "Coming soon: this page is being written.",
        "Until booking opens, write to",
        "Page not found",
      ]),
    );
    expect(englishOnly).not.toContain("Wild Canine Studios");
    expect(englishOnly).not.toContain("info@wildcaninestudios.com");
    expect(englishIn("Contacto")).toEqual([]);
    expect(englishIn("Menú")).toEqual([]);
    expect(englishIn("Ir a Contact ahora")).toEqual(["Contact"]);
    expect(
      englishIn("Pendiente: Coming soon: this page is being written."),
    ).toEqual(["Coming soon: this page is being written."]);
  });

  it("F-05 AC-027 AC-029 the check finds a text and a name written in the code", () => {
    renderInLocale(
      "es",
      <p>
        Hecho a mano
        <button type="button" aria-label="Abrir ahora">
          Menú
        </button>
      </p>,
    );
    expect(writtenInCode("es")).toEqual({
      shown: ["Hecho a mano", "Menú", "Abrir ahora"],
      texts: ["Hecho a mano"],
      names: ["Abrir ahora"],
    });
  });

  it("F-06 AC-032 the check reads the literal parts of a message, its plural branches included", () => {
    expect(
      fragmentsOf(
        "{minutes} minutes · {photos, plural, one {# edited photo} other {# edited photos}}",
      ),
    ).toEqual(["minutes ·", "edited photo", "edited photos"]);
    expect(fragmentsOf("Version {version} · Updated {updated}")).toEqual([
      "Version",
      "· Updated",
    ]);
    expect(
      fragmentsOf("Until booking opens, write to <link>{email}</link>."),
    ).toEqual(["Until booking opens, write to", "."]);
  });

  it.each(locales)(
    "F-06 AC-032 in %s, a label of the message file around the page's data passes; a word or sign written beside them does not",
    (locale) => {
      const [service] = services;
      if (service === undefined) throw new Error("no service");
      // Typed as a plain record, so the translator accepts any key of the file.
      const t = createTranslator({
        locale,
        messages: messagesFor(locale) as Record<string, Record<string, string>>,
        namespace: "Services",
      });
      const meta = t("serviceMeta", {
        minutes: service.sessionMinutes,
        photos: service.photoCount,
      });
      const label = t("bookServiceLabel", { service: service.name[locale] });
      renderInLocale(
        locale,
        <p>
          {meta}
          <button type="button" aria-label={label}>
            {formatUsd(service.priceCents)}
          </button>
          <span>{`${meta} extra`}</span>
          <span>{`${formatUsd(service.priceCents)} ×`}</span>
          <span aria-label={`${label} ahora`}>{service.name[locale]}</span>
        </p>,
      );
      expect(writtenInCode(locale)).toEqual({
        shown: [
          meta,
          formatUsd(service.priceCents),
          `${meta} extra`,
          `${formatUsd(service.priceCents)} ×`,
          service.name[locale],
          label,
          `${label} ahora`,
        ],
        texts: [`${meta} extra`, `${formatUsd(service.priceCents)} ×`],
        names: [`${label} ahora`],
      });
    },
  );

  it.each(cases)(
    "F-05 AC-027 AC-029 F-06 AC-032 %s (%s), its frame and its open menu take every text from the message file of its language or from the page's data",
    async (address, locale, page) => {
      navigation.pathname = address;
      const route = routeOf(page, locale);
      await renderInFrame(locale, await route.render());
      const closed = expectFromMessageFiles(locale);
      openMenu(locale);
      const open = expectFromMessageFiles(locale);
      if (locale === "es") {
        const title = String((await route.metadata()).title);
        expectNoEnglish([...closed, ...open, title]);
      }
    },
  );

  it.each([
    ["en", "/no-existe"],
    ["es", "/es/no-existe"],
  ] as const)(
    "F-05 AC-027 AC-029 the global not-found page (%s, %s) takes every text from the message file of its language",
    async (locale, pathname) => {
      request.locale = locale;
      navigation.pathname = pathname;
      await renderDocument(locale, await GlobalNotFound());
      const shown = expectFromMessageFiles(locale);
      if (locale === "es") {
        const title = String((await notFoundMetadata()).title);
        expectNoEnglish([...shown, title]);
      }
    },
  );

  it.each(locales)(
    "F-05 AC-027 AC-029 the locale not-found page in %s takes every text from the message file of its language",
    async (locale) => {
      navigation.pathname = locale === "en" ? "/policies" : "/es/policies";
      await renderInFrame(locale, <LocaleNotFound />);
      const shown = expectFromMessageFiles(locale);
      if (locale === "es") expectNoEnglish(shown);
    },
  );
});
