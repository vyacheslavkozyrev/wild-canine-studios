import { STUDIO_PLACEHOLDERS, emailMessage } from "./email-catalog.js";
import type { EmailLanguage } from "./email-documents.js";

// The data rules of F-09: what a send may carry, which language it uses, and
// how a value goes into a stored text. A problem names the placeholder, never
// the value.

export type EmailDataProblemCode =
  "missing_data" | "unknown_data" | "invalid_data";

export interface EmailDataProblem {
  readonly code: EmailDataProblemCode;
  readonly name: string;
}

export interface EmailDataOptions {
  /** `http://localhost` is accepted for a link outside production. */
  readonly allowLocalhost: boolean;
}

const HTTPS_LINK = /^https:\/\/[^\s/?#@]+(?:[/?#]\S*)?$/i;
const LOCAL_LINK = /^http:\/\/localhost(?::\d{1,5})?(?:[/?#]\S*)?$/i;

function isAllowedLink(value: string, allowLocalhost: boolean): boolean {
  return HTTPS_LINK.test(value) || (allowLocalhost && LOCAL_LINK.test(value));
}

/**
 * Checks the data of a send against the catalog: a required value is present
 * and not blank, a value the message does not allow is refused, and a `link`
 * is an `https` address. An unknown key has no rules and returns no problem.
 */
export function validateEmailData(
  key: string,
  data: Readonly<Record<string, string>>,
  options: EmailDataOptions,
): EmailDataProblem[] {
  const definition = emailMessage(key);
  if (definition === undefined) return [];
  const problems: EmailDataProblem[] = [];
  const known = new Set<string>(STUDIO_PLACEHOLDERS);
  for (const placeholder of definition.placeholders) {
    known.add(placeholder.name);
    const value = Object.hasOwn(data, placeholder.name)
      ? data[placeholder.name]
      : undefined;
    if (value === undefined) {
      if (placeholder.required) {
        problems.push({ code: "missing_data", name: placeholder.name });
      }
    } else if (placeholder.kind === "link") {
      if (!isAllowedLink(value, options.allowLocalhost)) {
        problems.push({ code: "invalid_data", name: placeholder.name });
      }
    } else if (placeholder.required && value.trim() === "") {
      problems.push({ code: "missing_data", name: placeholder.name });
    }
  }
  for (const name of Object.keys(data)) {
    if (!known.has(name)) problems.push({ code: "unknown_data", name });
  }
  return problems;
}

/** `en` or `es` as passed; anything else is English; a studio message is English. */
export function resolveEmailLanguage(
  key: string,
  language: unknown,
): EmailLanguage {
  if (emailMessage(key)?.recipient !== "client") return "en";
  return language === "es" ? "es" : "en";
}

const PLACEHOLDER = /\{([A-Za-z][A-Za-z0-9]*)\}/g;

/**
 * Replaces each `{name}` in one pass, so a value is never read as a
 * placeholder. A name with no value becomes empty; `escape` is applied to
 * every value.
 */
export function fillPlaceholders(
  text: string,
  values: Readonly<Record<string, string>>,
  escape: (value: string) => string,
): string {
  return text.replace(PLACEHOLDER, (_match, name: string) =>
    Object.hasOwn(values, name) ? escape(values[name] ?? "") : "",
  );
}

const LINE_BREAKS = new RegExp("[\\r\\n\\u2028\\u2029]+", "g");

/** A value for a subject: line breaks become spaces, so no header can be added. */
export function singleLine(value: string): string {
  return value.replace(LINE_BREAKS, " ");
}

/** A value for HTML: the characters that start markup are escaped. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
