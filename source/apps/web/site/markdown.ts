import markdownIt, { type StateInline } from "markdown-it";

// The Markdown renderer of the content files (F-06 AC-030, AC-027): headings,
// paragraphs, emphasis, lists, links and tables; raw HTML off, so a content
// file cannot inject markup. Two inline marks of the site:
// `[[placeholder:phone, to be added]]` for an item the owner still supplies,
// shown as a labelled placeholder, and `[[blank:full name]]` for a blank
// filled in at signing (the photo release). Any other `[[…]]`, and any
// other bracket left in the output, fails.

export interface RenderOptions {
  /** The tag of a labelled placeholder in the page's language ("Placeholder"). */
  readonly placeholderTag: string;
  /** The content file the Markdown comes from (`en/policies/release.md`),
   * named in a render error; "content" when not given. */
  readonly file?: string;
}

const MARKS = ["placeholder", "blank"] as const;
type Mark = (typeof MARKS)[number];

const MARK = /^\[\[([a-z]+):([^[\]]+)\]\]/;

function isMark(kind: string): kind is Mark {
  return (MARKS as readonly string[]).includes(kind);
}

function mark(state: StateInline, silent: boolean): boolean {
  const { src, pos } = state;
  if (!src.startsWith("[[", pos)) {
    return false;
  }
  const found = MARK.exec(src.slice(pos, state.posMax));
  const kind = found?.[1] ?? "";
  const label = found?.[2]?.trim() ?? "";
  if (found === null || !isMark(kind) || label === "") {
    const end = src.indexOf("]]", pos);
    const text = end === -1 ? src.slice(pos) : src.slice(pos, end + 2);
    throw new Error(
      `${fileOf(state.env)}: "${text}" is not a placeholder or a blank`,
    );
  }
  if (!silent) {
    const token = state.push(kind, "span", 0);
    token.content = label;
  }
  state.pos += found[0].length;
  return true;
}

function placeholderTagOf(env: unknown): string {
  const tag: unknown = (env as Partial<RenderOptions> | undefined)
    ?.placeholderTag;
  return typeof tag === "string" ? tag : "";
}

function fileOf(env: unknown): string {
  const file: unknown = (env as Partial<RenderOptions> | undefined)?.file;
  return typeof file === "string" ? file : "content";
}

// One renderer for every text; the page's language reaches the placeholder
// rule through markdown-it's `env`, the options of one render.
const md = markdownIt({
  html: false,
  linkify: false,
  typographer: false,
});
md.inline.ruler.before("link", "wcs_mark", mark);
const escape = md.utils.escapeHtml;
md.renderer.rules["placeholder"] = (tokens, index, _options, env) =>
  `<span data-mark="placeholder">${escape(placeholderTagOf(env))}: ${escape(tokens[index]?.content ?? "")}</span>`;
md.renderer.rules["blank"] = (tokens, index) =>
  `<span data-mark="blank">${escape(tokens[index]?.content ?? "")}</span>`;
// A table sits in its own box, which scrolls sideways when the table is wider
// than the screen, so the page never does (screen 12, note 3); the table keeps
// its table layout and semantics.
md.renderer.rules["table_open"] = (tokens, index, options, _env, self) =>
  `<div data-scroll="table">\n${self.renderToken(tokens, index, options)}`;
md.renderer.rules["table_close"] = (tokens, index, options, _env, self) =>
  `${self.renderToken(tokens, index, options)}</div>\n`;

const BRACKET = /[[\]]/;

/**
 * Renders a content file's Markdown body to HTML. Fails on any `[` or `]` left
 * in the output (an unclosed mark, or an owner item still written `[phone]`),
 * so no page shows a raw bracket (AC-027); link addresses are percent-encoded,
 * so a bracket can only come from the text.
 */
export function renderMarkdown(body: string, options: RenderOptions): string {
  const html = md.render(body, { ...options });
  const found = BRACKET.exec(html);
  if (found !== null) {
    const excerpt = html.slice(Math.max(0, found.index - 20), found.index + 20);
    throw new Error(
      `${fileOf(options)}: a raw bracket is left near "${excerpt}"; write an owner item as [[placeholder:…]] and a signing blank as [[blank:…]]`,
    );
  }
  return html;
}
