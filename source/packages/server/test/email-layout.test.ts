import { describe, expect, it } from "vitest";
import { STUDIO } from "@wcs/core";
import { renderEmailLayout, type EmailLayoutInput } from "../src/email/layout";
import { renderMarkdownEmail } from "../src/email/markdown";

function layout(
  over: Partial<EmailLayoutInput> = {},
  markdown = "Hello [link](https://example.com/x)",
) {
  const body = renderMarkdownEmail(markdown);
  return renderEmailLayout({
    language: "en",
    subject: "Your booking",
    bodyHtml: body.html,
    bodyText: body.text,
    studio: STUDIO,
    ...over,
  });
}

describe("F-09 AC-011 the shared email layout", () => {
  it("F-09 AC-011 shows the studio name as the logo text in the brand colour", () => {
    const { html } = layout();
    expect(html).toContain(`color:#a4471f;">${STUDIO.name}</td>`);
  });

  it("F-09 AC-011 has the body, with its link as a normal link", () => {
    const { html } = layout();
    expect(html).toContain('<a href="https://example.com/x"');
  });

  it("F-09 AC-011 footer has the email and the site address", () => {
    const { html } = layout();
    expect(html).toContain(`href="mailto:${STUDIO.email}"`);
    expect(html).toContain(`href="${STUDIO.siteUrl}"`);
  });

  it("F-09 AC-011 footer shows the phone only when it is set", () => {
    const withPhone = layout({ studio: { ...STUDIO, phone: "847-555-0100" } });
    expect(withPhone.html).toContain("847-555-0100");
    expect(withPhone.text).toContain("847-555-0100");
    const without = layout({ studio: { ...STUDIO, phone: "  " } });
    expect(without.html.match(/<p /g)).toHaveLength(
      (withPhone.html.match(/<p /g) ?? []).length - 1,
    );
  });

  it.each(["en", "es"] as const)(
    "F-09 AC-011 the document has lang %s",
    (language) => {
      expect(layout({ language }).html).toContain(`<html lang="${language}">`);
    },
  );

  it("F-09 AC-011 uses inline styles only and no remote content", () => {
    const { html } = layout();
    for (const bad of [
      "<style",
      "<script",
      "<img",
      "<link ",
      "<iframe",
      "src=",
      "url(",
    ]) {
      expect(html).not.toContain(bad);
    }
    expect(html).not.toMatch(/\sclass=/);
  });

  it("F-09 AC-011 escapes the subject and studio values", () => {
    const { html } = layout({
      subject: "<b>x</b>",
      studio: { ...STUDIO, name: "A & B" },
    });
    expect(html).toContain("<title>&lt;b&gt;x&lt;/b&gt;</title>");
    expect(html).toContain("A &amp; B");
  });

  it("F-09 AC-011 the text part has the same content without markup", () => {
    const { text } = layout();
    expect(text).toBe(
      `${STUDIO.name}\n\nHello link (https://example.com/x)\n\n--\n${STUDIO.name}\n${STUDIO.email}\n${STUDIO.siteUrl}\n`,
    );
    expect(text).not.toMatch(/<[a-z/]/i);
  });
});
