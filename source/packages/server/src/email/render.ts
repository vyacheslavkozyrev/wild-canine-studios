import {
  emailMessage,
  escapeHtml,
  resolveEmailLanguage,
  singleLine,
  validateEmailData,
} from "@wcs/core";
import type {
  EmailDataProblem,
  EmailLanguage,
  EmailTemplateInput,
  StudioSettings,
} from "@wcs/core";
import { renderEmailLayout } from "./layout.js";
import { renderMarkdownEmail } from "./markdown.js";

// Renders one email (F-09 AC-007, AC-008, AC-010): checks the data with
// `core`, then fills the stored text. A value is never read as Markdown: the
// body is rendered with opaque tokens in place of the placeholders, and each
// token is replaced in the finished HTML (escaped) and text (as typed). A link
// value stands in for a link target only through a token shaped as an https
// address, so a text value can never become a link.

export type RenderEmailError =
  | { readonly code: "unknown_message" }
  | { readonly code: "invalid_data"; readonly problems: EmailDataProblem[] }
  | { readonly code: "template_invalid" };

export interface RenderedEmail {
  readonly subject: string;
  readonly html: string;
  readonly text: string;
}

export type RenderEmailResult =
  | { readonly ok: true; readonly value: RenderedEmail }
  | { readonly ok: false; readonly error: RenderEmailError };

export interface RenderEmailInput {
  readonly key: string;
  readonly language: unknown;
  readonly data: Readonly<Record<string, string>>;
  readonly template: EmailTemplateInput;
  readonly studio: StudioSettings;
  /** `http://localhost` links are accepted outside production. */
  readonly allowLocalhost?: boolean;
}

const PLACEHOLDER = /\{([A-Za-z][A-Za-z0-9]*)\}/g;

// The tokens use a letter run that the stored text does not contain, so typed
// text can never be read as a token.
function markerFor(text: string): string {
  let marker = "zq";
  while (text.toLowerCase().includes(marker)) marker += "q";
  return marker;
}

function studioValues(studio: StudioSettings): Record<string, string> {
  return {
    studioName: studio.name,
    studioEmail: studio.email,
    studioPhone: studio.phone,
    ownerFirstName: studio.ownerFirstName,
    siteUrl: studio.siteUrl,
  };
}

function fail(error: RenderEmailError): RenderEmailResult {
  return { ok: false, error };
}

export function renderEmail(input: RenderEmailInput): RenderEmailResult {
  const definition = emailMessage(input.key);
  if (definition === undefined) return fail({ code: "unknown_message" });
  const problems = validateEmailData(input.key, input.data, {
    allowLocalhost: input.allowLocalhost ?? false,
  });
  if (problems.length > 0) return fail({ code: "invalid_data", problems });

  const language: EmailLanguage = resolveEmailLanguage(
    input.key,
    input.language,
  );
  const subjectText = input.template.subject[language];
  const bodyText = input.template.body[language];
  if (
    input.template.key !== input.key ||
    subjectText === undefined ||
    bodyText === undefined
  ) {
    return fail({ code: "template_invalid" });
  }

  const linkNames = new Set(
    definition.placeholders.filter((p) => p.kind === "link").map((p) => p.name),
  );
  const values: Record<string, string> = {
    ...input.data,
    ...studioValues(input.studio),
  };
  const get = (name: string): string =>
    Object.hasOwn(values, name) ? (values[name] ?? "") : "";

  const subject = subjectText.replace(PLACEHOLDER, (_m, name: string) =>
    singleLine(get(name)),
  );

  // A link target is a token shaped as an https address, only for a value
  // that is one; every other placeholder is a token that is not a link.
  const marker = markerFor(bodyText);
  const token = new RegExp(
    `https://${marker}ln(\\d+)${marker}\\.example|${marker}ph(\\d+)${marker}`,
    "g",
  );
  const slots: string[] = [];
  const markdown = bodyText.replace(PLACEHOLDER, (_m, name: string) => {
    const value = get(name);
    const index = slots.push(value) - 1;
    const asLink =
      (linkNames.has(name) || name === "siteUrl") &&
      value.startsWith("https://");
    return asLink
      ? `https://${marker}ln${index}${marker}.example`
      : `${marker}ph${index}${marker}`;
  });

  const rendered = renderMarkdownEmail(markdown);
  const fill = (text: string, escape: (value: string) => string): string =>
    text.replace(token, (_m, link: string | undefined, plain?: string) =>
      escape(slots[Number(link ?? plain)] ?? ""),
    );
  const bodyHtml = fill(rendered.html, escapeHtml);
  const bodyPlain = fill(rendered.text, (value) => value);

  const layout = renderEmailLayout({
    language,
    subject,
    bodyHtml,
    bodyText: bodyPlain,
    studio: input.studio,
  });
  return { ok: true, value: { subject, html: layout.html, text: layout.text } };
}
