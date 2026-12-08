import { SEED_CONTENT_DIR } from "@wcs/server";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

type Flat = Map<string, unknown>;

// Texts that are the same in both languages (AC-030): the brand name, the
// Instagram handle, the language codes and names, and texts made only of those.
const sameInBothLanguages = new Set([
  "Brand.name",
  "Brand.logoName",
  "Brand.logoSub",
  "Metadata.title",
  "LanguageSwitch.short.en",
  "LanguageSwitch.short.es",
  "LanguageSwitch.name.en",
  "LanguageSwitch.name.es",
  "Footer.instagramLabel",
  "Footer.instagramHandle",
  "Contact.instagramLabel",
  "Contact.instagramHandle",
  "HolidayOffer.windowRange",
  "Portfolio.filterGotchaDay",
  "Pages.home",
  "NotFound.tag",
  "ServerError.tag",
]);

function load(locale: string): unknown {
  const file = join(
    dirname(fileURLToPath(import.meta.url)),
    "..",
    "messages",
    `${locale}.json`,
  );
  return JSON.parse(readFileSync(file, "utf8")) as unknown;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function flatten(value: unknown, prefix = "", into: Flat = new Map()): Flat {
  if (isObject(value)) {
    for (const [key, inner] of Object.entries(value)) {
      flatten(inner, prefix ? `${prefix}.${key}` : key, into);
    }
  } else {
    into.set(prefix, value);
  }
  return into;
}

function missingKeys(from: Flat, to: Flat): string[] {
  return [...from.keys()].filter((key) => !to.has(key));
}

function emptyKeys(messages: Flat): string[] {
  return [...messages]
    .filter(([, value]) => typeof value !== "string" || value.trim() === "")
    .map(([key]) => key);
}

function copiedKeys(en: Flat, es: Flat, allowed: Set<string>): string[] {
  return [...es]
    .filter(([key, value]) => !allowed.has(key) && en.get(key) === value)
    .map(([key]) => key);
}

function argumentsOf(value: unknown): string[] {
  if (typeof value !== "string") return [];
  const names = [...value.matchAll(/\{\s*(\w+)/g)].flatMap(
    (match) => match[1] ?? [],
  );
  return [...new Set(names)].sort();
}

function argumentMismatches(en: Flat, es: Flat): string[] {
  return [...en]
    .filter(([key, value]) => {
      const translated = argumentsOf(es.get(key));
      return argumentsOf(value).join() !== translated.join();
    })
    .map(([key]) => key);
}

const en = flatten(load("en"));
const es = flatten(load("es"));

describe("F-05 message files", () => {
  it("F-05 AC-028 both files have exactly the same keys", () => {
    expect(missingKeys(en, es), "missing from es.json").toEqual([]);
    expect(missingKeys(es, en), "missing from en.json").toEqual([]);
  });

  it.each([
    ["en", en],
    ["es", es],
  ])("F-05 AC-028 no value in %s.json is empty", (_locale, messages) => {
    expect(emptyKeys(messages)).toEqual([]);
  });

  it("F-05 AC-030 every Spanish value differs from English outside the allow-list", () => {
    expect(copiedKeys(en, es, sameInBothLanguages)).toEqual([]);
  });

  it("F-05 AC-030 every allow-listed key exists in both files", () => {
    expect(
      [...sameInBothLanguages].filter((key) => !en.has(key) || !es.has(key)),
    ).toEqual([]);
  });

  it("F-05 AC-028 every value uses the same arguments in both files", () => {
    expect(argumentMismatches(en, es)).toEqual([]);
  });

  it("F-05 AC-024 the booking line names the studio email as an argument inside the link tag", () => {
    for (const messages of [en, es]) {
      expect(messages.get("Stub.bookingLine")).toContain(
        "<link>{email}</link>",
      );
    }
  });
});

// The labels the pages add around the content (F-07 AC-032): section
// headings, buttons, the legal review banner, placeholders, the version line
// and the error page's texts.
const labelsAroundContent = [
  "Home.workHeading",
  "Home.servicesHeading",
  "Home.howHeading",
  "Home.whereHeading",
  "NotFound.homeLink",
  "Prose.placeholderTag",
  "Policy.listLabel",
  "Policy.versionLine",
  "Policy.draftTitle",
  "Policy.draftText",
  "ServerError.tag",
  "ServerError.title",
  "ServerError.text",
  "ServerError.homeLink",
];

// Every line of the seed files, without Markdown marks around it.
function seedLines(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? seedLines(join(dir, entry.name))
      : readFileSync(join(dir, entry.name), "utf8")
          .split("\n")
          .map((line) => line.replace(/^[#>*_\s-]+|[*_\s]+$/g, "")),
  );
}

describe("F-07 labels around the content stay in the message files", () => {
  it.each([
    ["en", en],
    ["es", es],
  ])("F-07 AC-032 every label is in %s.json", (_locale, messages) => {
    expect(labelsAroundContent.filter((key) => !messages.has(key))).toEqual([]);
  });

  it("F-07 AC-032 no label moves into the seeded content", () => {
    const lines = new Set(seedLines(SEED_CONTENT_DIR));
    expect(lines.size).toBeGreaterThan(1);
    const moved = labelsAroundContent
      .flatMap((key) => [en.get(key), es.get(key)])
      .filter((value): value is string => typeof value === "string")
      .filter((value) => lines.has(value));
    expect(moved).toEqual([]);
  });
});

describe("F-05 message file checks catch faults", () => {
  const reference = flatten({ a: { b: "One", c: "Two" }, d: "Three" });

  it.each([
    ["a key missing", { a: { b: "Uno" }, d: "Tres" }, ["a.c"], [], []],
    ["an empty value", { a: { b: "Uno", c: " " }, d: "Tres" }, [], ["a.c"], []],
    ["a non-text value", { a: { b: "Uno", c: 2 }, d: "Tres" }, [], ["a.c"], []],
    [
      "a copied value",
      { a: { b: "Uno", c: "Two" }, d: "Tres" },
      [],
      [],
      ["a.c"],
    ],
    ["no fault", { a: { b: "Uno", c: "Dos" }, d: "Tres" }, [], [], []],
  ])(
    "F-05 AC-028 AC-030 names the key for %s",
    (_case, translated, missing, empty, copied) => {
      const flat = flatten(translated);
      expect(missingKeys(reference, flat)).toEqual(missing);
      expect(emptyKeys(flat)).toEqual(empty);
      expect(copiedKeys(reference, flat, new Set())).toEqual(copied);
    },
  );

  it("F-05 AC-028 names a key present only in the translation", () => {
    const flat = flatten({ a: { b: "Uno", c: "Dos" }, d: "Tres", e: "Cuatro" });
    expect(missingKeys(flat, reference)).toEqual(["e"]);
  });

  it.each([
    ["an argument dropped", { t: "Escriba a" }, ["t"]],
    ["an argument renamed", { t: "Escriba a {correo}" }, ["t"]],
    ["the same argument", { t: "Escriba a {email}" }, []],
  ])("F-05 AC-028 names the key for %s", (_case, translated, mismatched) => {
    const english = flatten({ t: "Write to {email}" });
    expect(argumentMismatches(english, flatten(translated))).toEqual(
      mismatched,
    );
  });

  it("F-05 AC-030 lets an allow-listed key keep the English value", () => {
    const flat = flatten({ a: { b: "Uno", c: "Two" }, d: "Tres" });
    expect(copiedKeys(reference, flat, new Set(["a.c"]))).toEqual([]);
  });
});
