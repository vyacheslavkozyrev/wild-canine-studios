import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SEED_CONTENT_DIR, splitSeedFile } from "../src/seed/launch";

// The seed data's text files as a whole (F-06 AC-028, now over the seed data
// of F-07 AC-025): every file has its pair in the other language, none is
// empty, and each Spanish body differs from the English one.

const locales = ["en", "es"] as const;
type Locale = (typeof locales)[number];

/** The text files of a language, as `<name>` without `.md` (`faq`,
 * `policies/release`). */
function filesOf(locale: Locale): string[] {
  return readdirSync(join(SEED_CONTENT_DIR, locale), {
    recursive: true,
    encoding: "utf8",
  })
    .filter((file) => file.endsWith(".md"))
    .map((file) => file.slice(0, -".md".length).split("\\").join("/"))
    .sort();
}

function bodyOf(locale: Locale, name: string): string {
  const file = join(SEED_CONTENT_DIR, locale, `${name}.md`);
  return splitSeedFile(readFileSync(file, "utf8")).body;
}

/** The files of one language that have no file at the same path in the
 * other, named with their language (`es/prepare.md`). */
function unpaired(files: Record<Locale, readonly string[]>): string[] {
  const missing = (from: Locale, to: Locale) =>
    files[from]
      .filter((name) => !files[to].includes(name))
      .map((name) => `${from}/${name}.md`);
  return [...missing("en", "es"), ...missing("es", "en")];
}

const files = { en: filesOf("en"), es: filesOf("es") };

describe("F-06 AC-028 F-07 AC-025 the pairing check catches faults", () => {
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
});

describe("F-06 AC-028 F-07 AC-025 the seed data's text files", () => {
  it("F-07 AC-025 the English and Spanish folders hold files", () => {
    expect(files.en.length).toBeGreaterThan(0);
    expect(files.es.length).toBeGreaterThan(0);
  });

  it("F-06 AC-028 every seed file has a pair at the same path in the other language", () => {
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
