import { describe, expect, it } from "vitest";
import { renderMarkdownEmail } from "../src/email/markdown";

describe("F-09 AC-012 Markdown of an email body", () => {
  const allowed: readonly [string, string, string][] = [
    ["a paragraph", "Hello Sam", "<p"],
    ["bold", "a **strong** word", "<strong>strong</strong>"],
    ["italic", "an *emphasised* word", "<em>emphasised</em>"],
    ["a heading", "## Your session", "<h2"],
    ["a bullet list", "- one\n- two", "<ul"],
    ["a numbered list", "1. one\n2. two", "<ol"],
    ["a line break", "line one\nline two", "<br>"],
    [
      "an https link",
      "[site](https://example.com/a)",
      'href="https://example.com/a"',
    ],
    [
      "a mailto link",
      "[mail](mailto:a@example.com)",
      'href="mailto:a@example.com"',
    ],
  ];

  it.each(allowed)("F-09 AC-012 renders %s", (_name, source, expected) => {
    expect(renderMarkdownEmail(source).html).toContain(expected);
  });

  const refused: readonly [string, string][] = [
    ["a javascript link", "[x](javascript:alert(1))"],
    ["an http link", "[x](http://example.com)"],
    ["a data link", "[x](data:text/html;base64,AAAA)"],
    ["a relative link", "[x](/path)"],
  ];

  it.each(refused)("F-09 AC-012 does not link %s", (_name, source) => {
    const { html } = renderMarkdownEmail(source);
    expect(html).not.toContain("<a ");
    expect(html).not.toContain("href");
  });

  it("F-09 AC-012 escapes raw HTML", () => {
    const { html, text } = renderMarkdownEmail(
      'a <script>alert(1)</script> <b onclick="x">b</b>\n\n<div>block</div>',
    );
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<b ");
    expect(html).not.toContain("<div");
    expect(html).toContain("&lt;script&gt;");
    expect(text).toContain("<script>");
  });

  it("F-09 AC-012 does not render an image", () => {
    const { html } = renderMarkdownEmail("![cat](https://example.com/c.png)");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("src=");
  });

  it("F-09 AC-012 does not render code, quotes, rules or tables", () => {
    const { html } = renderMarkdownEmail(
      "```\ncode\n```\n\n> quote\n\n---\n\n| a | b |\n|---|---|\n| 1 | 2 |",
    );
    for (const tag of ["<pre", "<code", "<blockquote", "<hr", "<table"]) {
      expect(html).not.toContain(tag);
    }
  });
});

describe("F-09 AC-011 plain-text part of a body", () => {
  it("F-09 AC-011 writes links out in full", () => {
    const { text } = renderMarkdownEmail(
      "See [the gallery](https://example.com/g) or [write](mailto:a@example.com).",
    );
    expect(text).toBe(
      "See the gallery (https://example.com/g) or write (mailto:a@example.com).",
    );
  });

  it("F-09 AC-011 does not repeat a link whose text is its address", () => {
    expect(
      renderMarkdownEmail("[https://example.com](https://example.com)").text,
    ).toBe("https://example.com");
  });

  it("F-09 AC-011 has no markup and keeps blocks apart", () => {
    const { text } = renderMarkdownEmail(
      "# Title\n\nA **bold** and *soft* line\nnext line\n\n- one\n- two\n\n1. first\n2. second",
    );
    expect(text).toBe(
      "Title\n\nA bold and soft line\nnext line\n\n- one\n- two\n\n1. first\n2. second",
    );
  });

  it("F-09 AC-011 keeps the items of a nested list", () => {
    expect(renderMarkdownEmail("- one\n  - inner\n- two").text).toBe(
      "- one\n- inner\n- two",
    );
  });
});
