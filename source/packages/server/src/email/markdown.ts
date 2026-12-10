import markdownIt from "markdown-it";
import type { Token } from "markdown-it";

// The Markdown of an email body (F-09 AC-012): paragraphs, bold, italic,
// links, lists, headings and line breaks, and nothing else. Raw HTML is
// escaped, images and every other construct are not recognised, and a link
// must be `https` or `mailto:`; anything else stays as plain text. The HTML
// carries inline styles only, as mail programs ignore a stylesheet.

export interface RenderedMarkdown {
  readonly html: string;
  readonly text: string;
}

export const EMAIL_COLORS = {
  bark: "#2b2118",
  barkSoft: "#5e4d40",
  rust: "#a4471f",
  forest: "#2f4a3a",
  cream: "#fbf6ee",
  paper: "#ffffff",
  line: "#e2d4c1",
} as const;

const FONT_BODY = "'Nunito','Trebuchet MS',Arial,sans-serif";
const FONT_DISPLAY = "'Fraunces',Georgia,serif";

const STYLES: Readonly<Record<string, string>> = {
  p: `margin:0 0 16px;font-family:${FONT_BODY};font-size:17px;line-height:1.55;color:${EMAIL_COLORS.bark};`,
  h: `margin:24px 0 12px;font-family:${FONT_DISPLAY};line-height:1.25;color:${EMAIL_COLORS.bark};`,
  list: `margin:0 0 16px;padding-left:24px;font-family:${FONT_BODY};font-size:17px;line-height:1.55;color:${EMAIL_COLORS.bark};`,
  li: "margin:0 0 6px;",
  a: `color:${EMAIL_COLORS.forest};text-decoration:underline;`,
};

const HEADING_SIZES: Readonly<Record<string, string>> = {
  h1: "26px",
  h2: "22px",
  h3: "19px",
};

const LINK = /^(?:https:\/\/|mailto:)[^\s]+$/i;

const md = markdownIt("zero", { html: false, breaks: true, linkify: true });
// A bare https address becomes a link; a bare "www." or email address does not.
md.linkify.set({ fuzzyLink: false, fuzzyEmail: false, fuzzyIP: false });
md.enable([
  "linkify",
  "heading",
  "list",
  "emphasis",
  "link",
  "newline",
  "escape",
  "entity",
]);
md.validateLink = (url) => LINK.test(url.trim());

function styled(style: string) {
  return (tokens: Token[], index: number): string => {
    const token = tokens[index];
    if (token === undefined) return "";
    token.attrSet("style", style);
    return md.renderer.renderToken(tokens, index, md.options);
  };
}

md.renderer.rules["paragraph_open"] = styled(STYLES["p"] ?? "");
md.renderer.rules["bullet_list_open"] = styled(STYLES["list"] ?? "");
md.renderer.rules["ordered_list_open"] = styled(STYLES["list"] ?? "");
md.renderer.rules["list_item_open"] = styled(STYLES["li"] ?? "");
md.renderer.rules["link_open"] = styled(STYLES["a"] ?? "");
md.renderer.rules["heading_open"] = (tokens, index) => {
  const token = tokens[index];
  if (token === undefined) return "";
  const size = HEADING_SIZES[token.tag] ?? "17px";
  token.attrSet("style", `${STYLES["h"] ?? ""}font-size:${size};`);
  return md.renderer.renderToken(tokens, index, md.options);
};

function inlineText(children: readonly Token[]): string {
  let out = "";
  let href: string | undefined;
  let label = "";
  for (const child of children) {
    if (child.type === "link_open") {
      href = String(child.attrGet("href") ?? "");
      label = "";
    } else if (child.type === "link_close") {
      const shown = href?.replace(/^mailto:/i, "") ?? "";
      out += label === shown || label === href ? href : `${label} (${href})`;
      href = undefined;
    } else {
      const piece =
        child.type === "softbreak" || child.type === "hardbreak"
          ? "\n"
          : child.content;
      if (href === undefined) out += piece;
      else label += piece;
    }
  }
  return out;
}

function plainText(tokens: readonly Token[]): string {
  const blocks: string[] = [];
  const lists: { ordered: boolean; count: number; lines: string[] }[] = [];
  const items: string[][] = [];
  for (const token of tokens) {
    if (
      token.type === "bullet_list_open" ||
      token.type === "ordered_list_open"
    ) {
      lists.push({
        ordered: token.type === "ordered_list_open",
        count: 0,
        lines: [],
      });
    } else if (token.type === "list_item_open") {
      items.push([]);
      const top = lists[lists.length - 1];
      if (top !== undefined) top.count += 1;
    } else if (token.type === "list_item_close") {
      const top = lists[lists.length - 1];
      const marker = top?.ordered === true ? `${top.count}. ` : "- ";
      top?.lines.push(marker + (items.pop() ?? []).join("\n"));
    } else if (
      token.type === "bullet_list_close" ||
      token.type === "ordered_list_close"
    ) {
      const text = (lists.pop()?.lines ?? []).join("\n");
      const parent = items[items.length - 1];
      if (parent !== undefined) parent.push(text);
      else blocks.push(text);
    } else if (token.type === "inline") {
      const text = inlineText(token.children ?? []);
      const parent = items[items.length - 1];
      if (parent !== undefined) parent.push(text);
      else blocks.push(text);
    }
  }
  return blocks.join("\n\n");
}

/** Renders a Markdown body to the HTML of the body and its plain-text part. */
export function renderMarkdownEmail(markdown: string): RenderedMarkdown {
  const tokens = md.parse(markdown, {});
  return {
    html: md.renderer.render(tokens, md.options, {}),
    text: plainText(tokens),
  };
}
