import { cleanup, fireEvent, screen } from "@testing-library/react";
import { SERVICE_AREA, STUDIO } from "@wcs/core";
import { readers } from "@wcs/server";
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
import { loadPolicy } from "../content/policies";
import { renderMarkdown } from "../content/render";
import { catalogValues } from "../site/catalog-values";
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

/** The literal parts of a message, without its `{arguments}` and `<tags>`. */
function fragmentsOf(value: string): string[] {
  return value
    .split(/<\/?\w+>|\{[^}]*\}/)
    .map((part) => part.trim())
    .filter((part) => part !== "");
}

const values = {
  en: await catalogValues("en"),
  es: await catalogValues("es"),
};

/** The texts of the content files of a language (F-06 D4), as the pages show
 * them: each text node of their rendered Markdown, value fields filled. */
function contentTexts(locale: Locale): string[] {
  const folder = join(process.cwd(), "content", locale);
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

const content = { en: contentTexts("en"), es: contentTexts("es") };

const services = await readers().catalog.activeServices();
const photos = await readers().portfolio.featuredPhotos();

/** The texts of the readers' data (F-06 D1) as the home page shows them:
 * each service's name, description, price and its minutes and photos in the
 * message of its language (AC-008). */
function readerTexts(locale: Locale): string[] {
  // Typed as a plain record, so the translator accepts any key of the file.
  const t = createTranslator({
    locale,
    messages: messagesFor(locale) as Record<string, Record<string, string>>,
    namespace: "Home",
  });
  return services.flatMap((service) => [
    service.name[locale],
    service.description[locale],
    formatUsd(service.priceCents),
    t("serviceMeta", {
      minutes: service.sessionMinutes,
      photos: service.photoCount,
    }),
  ]);
}

/** The accessible names of the readers' data: each photo's description in
 * the page's language, its `alt` (AC-007), and each service's "Book this
 * session" link, which names the service (AC-011). */
function readerNames(locale: Locale): string[] {
  const t = createTranslator({
    locale,
    messages: messagesFor(locale) as Record<string, Record<string, string>>,
    namespace: "Services",
  });
  return [
    ...photos.map((photo) => photo.description[locale]),
    ...services.map((service) =>
      t("bookServiceLabel", { service: service.name[locale] }),
    ),
  ];
}

/** The texts of the policy files' front matter as the policy pages show them:
 * each title and version line (F-06 AC-022). */
function policyTexts(locale: Locale): string[] {
  const t = createTranslator({
    locale,
    messages: messagesFor(locale) as Record<string, Record<string, string>>,
    namespace: "Policy",
  });
  return policyIds.flatMap((id) => {
    const policy = loadPolicy(locale, id);
    return [
      policy.title,
      t("versionLine", {
        version: policy.version,
        updated: formatPolicyDate(policy.updated, locale),
      }),
    ];
  });
}

/** The texts a page in this language may show: the parts of its messages, the
 * texts of its content files, the policies' titles and version lines, the
 * readers' data, the service area statement and the studio email, which the frame takes from `@wcs/core` (F-06 AC-019). */
function allowedTexts(locale: Locale): Set<string> {
  return new Set([
    ...[...messages[locale].values()].flatMap(fragmentsOf),
    ...content[locale],
    ...readerTexts(locale),
    ...policyTexts(locale),
    SERVICE_AREA.statement[locale],
    STUDIO.email,
  ]);
}

/** The English texts a Spanish page must not show: every part of an English
 * message, except the texts that are the same in both languages (the brand
 * name, the email address, "EN" / "ES", "English" / "Español"). */
const englishOnly = [
  ...new Set(
    [...messages.en]
      .filter(([key, value]) => messages.es.get(key) !== value)
      .flatMap(([, value]) => fragmentsOf(value)),
  ),
].filter((text) => !allowedTexts("es").has(text));

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** The English texts found in a text, as whole words ("Contact" is not in
 * "Contacto"). */
function englishIn(text: string): string[] {
  return englishOnly.filter((english) =>
    new RegExp(
      `(?<![\\p{L}\\p{N}])${escape(english)}(?![\\p{L}\\p{N}])`,
      "u",
    ).test(text),
  );
}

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

/** The shown texts and names that are not in the message file of a
 * language. */
function notFromMessageFiles(locale: Locale) {
  const allowed = allowedTexts(locale);
  const allowedNames = new Set([
    ...messages[locale].values(),
    ...readerNames(locale),
  ]);
  const { texts, names } = shownTexts();
  return {
    shown: [...texts, ...names],
    texts: texts.filter((text) => !allowed.has(text)),
    names: names.filter((name) => !allowedNames.has(name)),
  };
}

function expectFromMessageFiles(locale: Locale) {
  const { shown, texts, names } = notFromMessageFiles(locale);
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

describe("F-05 no text written in the code", () => {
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
    expect(notFromMessageFiles("es")).toEqual({
      shown: ["Hecho a mano", "Menú", "Abrir ahora"],
      texts: ["Hecho a mano"],
      names: ["Abrir ahora"],
    });
  });

  it.each(cases)(
    "F-05 AC-027 AC-029 %s (%s), its frame and its open menu take every text from the message file of its language",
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
