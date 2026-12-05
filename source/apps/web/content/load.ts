import { readFileSync } from "node:fs";
import { join } from "node:path";

// The written text of the public pages (F-06 D4): `content/<locale>/<name>.md`,
// read from disk when a page is built. Server code only (it reads files); the
// pages are static, so this runs at build time and never in a browser.

/** The value fields a page text may name (F-06 D5), filled from the catalog,
 * the service area and the studio settings. */
export const VALUE_FIELDS = [
  "deposit",
  "extraPhoto",
  "deliveryDays",
  "galleryDays",
  "restoringFee",
  "referralPercent",
  "sessionMinutes",
  "radiusMiles",
  "email",
] as const;

export type ValueField = (typeof VALUE_FIELDS)[number];

/** The values for the fields of a text; a field the text names must be set. */
export type ValueFields = Readonly<Partial<Record<ValueField, string>>>;

export interface ContentFile {
  /** The flat `key: value` lines between the two `---` lines, if any. */
  readonly frontMatter: Readonly<Record<string, string>>;
  /** The Markdown after the front matter, with its value fields filled. */
  readonly body: string;
}

const FRONT_MATTER = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;
const FRONT_MATTER_LINE = /^([A-Za-z][\w-]*):(.*)$/;

/** Splits the front matter from the body; fails naming a malformed line. */
export function splitFrontMatter(
  source: string,
  file = "content",
): { frontMatter: Record<string, string>; body: string } {
  const match = FRONT_MATTER.exec(source);
  if (match === null) {
    return { frontMatter: {}, body: source };
  }
  const frontMatter: Record<string, string> = {};
  const lines = (match[1] ?? "").split(/\r?\n/);
  lines.forEach((line, index) => {
    if (line.trim() === "") {
      return;
    }
    const field = FRONT_MATTER_LINE.exec(line);
    if (field === null) {
      throw new Error(
        `${file}: front matter line ${index + 2} is not a "key: value" line`,
      );
    }
    const [, key = "", value = ""] = field;
    if (key in frontMatter) {
      throw new Error(`${file}: front matter field "${key}" is set twice`);
    }
    frontMatter[key] = value.trim();
  });
  return { frontMatter, body: source.slice(match[0].length) };
}

const VALUE_FIELD = /\{\{\s*([^{}\s]*)\s*\}\}/g;

function isValueField(name: string): name is ValueField {
  return (VALUE_FIELDS as readonly string[]).includes(name);
}

/**
 * Replaces each `{{field}}` with its value; fails naming the field when it is
 * unknown or has no value, so a text never shows an empty or raw field.
 */
export function fillValueFields(
  body: string,
  values: ValueFields,
  file = "content",
): string {
  const filled = body.replace(VALUE_FIELD, (_, name: string) => {
    if (!isValueField(name)) {
      throw new Error(`${file}: unknown value field "${name}"`);
    }
    const value = values[name];
    if (value === undefined || value.trim() === "") {
      throw new Error(`${file}: value field "${name}" has no value`);
    }
    return value;
  });
  if (filled.includes("{{") || filled.includes("}}")) {
    throw new Error(`${file}: a value field is not closed or not opened`);
  }
  return filled;
}

/** The default folder of the content files: `content/` of the web app, from
 * which `next build` and `next dev` run. */
function contentRoot(): string {
  return join(process.cwd(), "content");
}

const LOCALE = /^[a-z]{2}$/;
const NAME = /^[a-z0-9-]+(?:\/[a-z0-9-]+)*$/;

/** Reads `content/<locale>/<name>.md` (name may hold a folder, such as
 * `policies/release`) and fills its value fields. The locale and the name are
 * checked first, so a path can never leave the content folder. */
export function loadContent(
  locale: string,
  name: string,
  values: ValueFields = {},
  root: string = contentRoot(),
): ContentFile {
  if (!LOCALE.test(locale) || !NAME.test(name)) {
    throw new Error(
      `content: "${locale}/${name}" is not a content file name (lower-case letters, digits, "-" and "/")`,
    );
  }
  const file = `${locale}/${name}.md`;
  const source = readFileSync(join(root, locale, `${name}.md`), "utf8");
  const { frontMatter, body } = splitFrontMatter(source, file);
  return { frontMatter, body: fillValueFields(body, values, file) };
}
