import { SEED_CONTENT_DIR } from "@wcs/server";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  fillValueFields,
  loadContent,
  splitFrontMatter,
} from "../content/load";
import { sitePages } from "../site/pages";
import { routeOf } from "./frame-helpers";

// The content files as a whole (F-06 AC-028): every file has its pair in the
// other language, none is empty, each Spanish body differs from the English
// one, and every file is read by a page when the pages are built.

vi.mock("next-intl/server", async () => ({
  ...(await import("./intl-helpers")).intlServer,
}));

// The loader and the filler of the page texts read from the repositories
// (F-07), wrapped so the test sees which files the pages read.
vi.mock("../content/load", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../content/load")>();
  return {
    ...actual,
    loadContent: vi.fn(actual.loadContent),
    fillValueFields: vi.fn(actual.fillValueFields),
  };
});

const locales = ["en", "es"] as const;
type Locale = (typeof locales)[number];

const contentDir = SEED_CONTENT_DIR;

/** The content files of a language, as `<name>` without `.md` (`faq`,
 * `policies/release`). */
function filesOf(locale: Locale): string[] {
  return readdirSync(join(contentDir, locale), {
    recursive: true,
    encoding: "utf8",
  })
    .filter((file) => file.endsWith(".md"))
    .map((file) => file.slice(0, -".md".length).split("\\").join("/"))
    .sort();
}

function bodyOf(locale: Locale, name: string): string {
  const file = `${locale}/${name}.md`;
  return splitFrontMatter(
    readFileSync(join(contentDir, locale, `${name}.md`), "utf8"),
    file,
  ).body;
}

/** The files of one language that have no file at the same path in the
 * other, named with their language (`es/prepare.md`). */
function unpaired(files: Record<Locale, readonly string[]>): string[] {
  const [first, second] = locales;
  const missing = (from: Locale, to: Locale) =>
    files[from]
      .filter((name) => !files[to].includes(name))
      .map((name) => `${from}/${name}.md`);
  return [...missing(first, second), ...missing(second, first)];
}

/** The files no page reads. */
function unused(files: readonly string[], read: ReadonlySet<string>): string[] {
  return files.filter((file) => !read.has(file));
}

const files = { en: filesOf("en"), es: filesOf("es") };

describe("F-06 AC-028 the content file checks catch faults", () => {
  it.each([
    ["a pair in both languages", { en: ["faq"], es: ["faq"] }, []],
    [
      "a file only in English",
      { en: ["faq", "prepare"], es: ["faq"] },
      ["en/prepare.md"],
    ],
    [
      "a file only in Spanish",
      { en: [], es: ["policies/terms"] },
      ["es/policies/terms.md"],
    ],
  ])("F-06 AC-028 names the file for %s", (_case, given, expected) => {
    expect(unpaired(given)).toEqual(expected);
  });

  it("F-06 AC-028 names a file no page reads", () => {
    expect(unused(["en/faq.md", "en/old.md"], new Set(["en/faq.md"]))).toEqual([
      "en/old.md",
    ]);
  });
});

describe("F-06 AC-028 the content files", () => {
  it("F-06 AC-028 the English and Spanish folders hold files", () => {
    expect(files.en.length).toBeGreaterThan(0);
    expect(files.es.length).toBeGreaterThan(0);
  });

  it("F-06 AC-028 every content file has a pair at the same path in the other language", () => {
    expect(unpaired(files)).toEqual([]);
  });

  it.each(
    locales.flatMap((locale) =>
      files[locale].map(
        (name) => [`${locale}/${name}.md`, locale, name] as const,
      ),
    ),
  )("F-06 AC-028 %s is not empty", (_file, locale, name) => {
    expect(bodyOf(locale, name).trim()).not.toBe("");
  });

  it.each(files.es.filter((name) => files.en.includes(name)))(
    "F-06 AC-028 the Spanish body of %s differs from the English one",
    (name) => {
      expect(bodyOf("es", name).trim()).not.toBe(bodyOf("en", name).trim());
    },
  );
});

describe("F-06 AC-028 every content file is read by a page", () => {
  const read = new Set<string>();

  beforeAll(async () => {
    const loader = vi.mocked(loadContent);
    loader.mockClear();
    vi.mocked(fillValueFields).mockClear();
    for (const locale of locales) {
      for (const page of sitePages) {
        await routeOf(page, locale).render();
      }
    }
    for (const [locale, name] of loader.mock.calls) {
      read.add(`${locale}/${name}.md`);
    }
    for (const [, , file] of vi.mocked(fillValueFields).mock.calls) {
      if (file !== undefined) read.add(file);
    }
  });

  it("F-06 AC-028 the pages read content files", () => {
    expect(read.size).toBeGreaterThan(0);
  });

  it("F-06 AC-028 no content file is left unread by the pages of its language", () => {
    const all = locales.flatMap((locale) =>
      files[locale].map((name) => `${locale}/${name}.md`),
    );
    expect(unused(all, read)).toEqual([]);
  });
});
