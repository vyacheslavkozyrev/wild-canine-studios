import { SEED_CONTENT_DIR } from "@wcs/server";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { loadGalleryAdvice } from "../components/gallery/gallery-text";
import { fillValueFields } from "../site/value-fields";
import { sitePages } from "../site/pages";
import { routeOf } from "./frame-helpers";

// Every text of the seed data is read by a page (F-06 AC-028); the pairing
// and the bodies of the files are checked in `server`
// (`test/seed-content.test.ts`).

vi.mock("next-intl/server", async () => ({
  ...(await import("./intl-helpers")).intlServer,
}));

// The filler of the page texts, wrapped so the test sees which seed files'
// texts the pages read (each reader names the file it came from).
vi.mock("../site/value-fields", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../site/value-fields")>();
  return { ...actual, fillValueFields: vi.fn(actual.fillValueFields) };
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

/** The files no page reads. */
function unused(files: readonly string[], read: ReadonlySet<string>): string[] {
  return files.filter((file) => !read.has(file));
}

const files = { en: filesOf("en"), es: filesOf("es") };

describe("F-06 AC-028 the unread-file check catches faults", () => {
  it("F-06 AC-028 names a file no page reads", () => {
    expect(unused(["en/faq.md", "en/old.md"], new Set(["en/faq.md"]))).toEqual([
      "en/old.md",
    ]);
  });
});

describe("F-06 AC-028 every content file is read by a page", () => {
  const read = new Set<string>();

  beforeAll(async () => {
    vi.mocked(fillValueFields).mockClear();
    for (const locale of locales) {
      for (const page of sitePages) {
        await routeOf(page, locale).render();
      }
    }
    for (const locale of locales) await loadGalleryAdvice(locale);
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
