import { launchDocuments, type LaunchDocuments } from "@wcs/server";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// Value fields of the page texts (F-06 D5), and the about, FAQ, contact and
// policy texts taken from the launch documents of `server`'s seed data until
// those pages read the database (F-07 T018, T019); this folder leaves the
// site in T021. Server code only, never run in a browser.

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

const LOCALE = /^[a-z]{2}$/;
const NAME = /^[a-z0-9-]+(?:\/[a-z0-9-]+)*$/;

/** The launch documents, read once per process. */
let launch: LaunchDocuments | undefined;

/** The text `<locale>/<name>` of the launch documents; a policy's front
 * matter is that of its F-06 file (`draft` while under legal review). */
function launchText(locale: string, name: string) {
  launch ??= launchDocuments(new Date().toISOString());
  const { pageTexts, policyVersions } = launch;
  const page = pageTexts.find((text) => text.id === name);
  const policy = policyVersions.find((p) => `policies/${p.policyId}` === name);
  if ((locale === "en" || locale === "es") && page !== undefined) {
    return { frontMatter: {}, body: page.body[locale] };
  }
  if ((locale === "en" || locale === "es") && policy !== undefined) {
    const { title, version, legalReview, updatedAt, body } = policy;
    const status = legalReview === "reviewed" ? "reviewed" : "draft";
    const updated = updatedAt.slice(0, 10);
    const frontMatter = { title: title[locale], version, status, updated };
    return { frontMatter, body: body[locale] };
  }
  throw new Error(`content: "${locale}/${name}" is not a launch text`);
}

/** The text `<locale>/<name>` (name may hold a folder, such as
 * `policies/release`) with its value fields filled: from the launch
 * documents, or from `<root>/<locale>/<name>.md` when a folder is given. The
 * locale and the name are checked first, so a path can never leave `root`. */
export function loadContent(
  locale: string,
  name: string,
  values: ValueFields = {},
  root?: string,
): ContentFile {
  if (!LOCALE.test(locale) || !NAME.test(name)) {
    throw new Error(
      `content: "${locale}/${name}" is not a content file name (lower-case letters, digits, "-" and "/")`,
    );
  }
  const file = `${locale}/${name}.md`;
  const { frontMatter, body } =
    root === undefined
      ? launchText(locale, name)
      : splitFrontMatter(
          readFileSync(join(root, locale, `${name}.md`), "utf8"),
          file,
        );
  return { frontMatter, body: fillValueFields(body, values, file) };
}
