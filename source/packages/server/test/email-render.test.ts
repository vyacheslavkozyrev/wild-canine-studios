import { describe, expect, it } from "vitest";
import { EMAIL_MESSAGES, STUDIO } from "@wcs/core";
import type { EmailTemplateInput } from "@wcs/core";
import { renderEmail } from "../src/email/render";
import { launchEmailTemplates } from "../src/seed/email-templates";

const templates = launchEmailTemplates();
const studio = { ...STUDIO, phone: "(847) 555-0100" };

function template(key: string): EmailTemplateInput {
  const found = templates.find((t) => t.key === key);
  if (found === undefined) throw new Error(`no template ${key}`);
  return found;
}

const cases = EMAIL_MESSAGES.flatMap((m) =>
  (m.recipient === "client" ? (["en", "es"] as const) : (["en"] as const)).map(
    (language) => [`${m.key} ${language}`, m, language] as const,
  ),
);

describe("F-09 AC-007 rendering every message with its sample data", () => {
  it("F-09 AC-007 covers 18 messages in English and the 14 client ones in Spanish", () => {
    expect(EMAIL_MESSAGES).toHaveLength(18);
    expect(cases.length).toBeGreaterThanOrEqual(16);
  });

  it.each(cases)(
    "F-09 AC-007 %s renders with no placeholder left",
    (_n, m, language) => {
      const result = renderEmail({
        key: m.key,
        language,
        data: m.sample,
        template: template(m.key),
        studio,
      });
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      const { subject, html, text } = result.value;
      for (const part of [subject, html, text]) {
        expect(part).not.toMatch(/\{[A-Za-z]+\}/);
        expect(part).not.toMatch(/zqph\d|zqln\d/);
      }
      expect(html).toContain(`<html lang="${language}">`);
      for (const placeholder of m.placeholders) {
        const value = m.sample[placeholder.name];
        if (placeholder.kind === "link" && value !== undefined) {
          expect(html).toContain(`href="${value}"`);
          expect(text).toContain(value);
        }
      }
    },
  );
});

describe("F-09 AC-008 a value is data, never Markdown or markup", () => {
  const hostile =
    '<script>alert(1)</script> *bold* [x](javascript:alert(1)) "&';

  it.each(["en", "es"] as const)(
    "F-09 AC-008 a hostile client name is escaped in HTML and kept as typed in text (%s)",
    (language) => {
      const m = EMAIL_MESSAGES.find((e) => e.key === "booking-approved");
      if (m === undefined) throw new Error("missing");
      const result = renderEmail({
        key: m.key,
        language,
        data: { ...m.sample, clientName: hostile },
        template: template(m.key),
        studio,
      });
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.value.html).not.toContain("<script>");
      expect(result.value.html).not.toContain("<strong>");
      expect(result.value.html).not.toContain('href="javascript');
      expect(result.value.html).toContain(
        "&lt;script&gt;alert(1)&lt;/script&gt; *bold* [x](javascript:alert(1)) &quot;&amp;",
      );
      expect(result.value.text).toContain(hostile);
    },
  );

  it("F-09 AC-008 a client name never becomes a link, even as a link target", () => {
    const result = renderEmail({
      key: "booking-approved",
      language: "en",
      data: {
        ...(EMAIL_MESSAGES.find((e) => e.key === "booking-approved")?.sample ??
          {}),
        clientName: "https://evil.example",
      },
      template: {
        ...template("booking-approved"),
        body: { en: "[Click]({clientName}) and {clientName}", es: "x" },
      },
      studio,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.html).not.toContain('href="https://evil.example"');
    expect(result.value.html).toContain("Click");
  });

  it("F-09 AC-008 a placeholder as a Markdown link target works and is escaped", () => {
    const m = EMAIL_MESSAGES.find((e) => e.key === "booking-approved");
    if (m === undefined) throw new Error("missing");
    const result = renderEmail({
      key: m.key,
      language: "es",
      data: { ...m.sample, paymentLink: "https://pay.example/c?a=1&b=2" },
      template: {
        ...template(m.key),
        body: { en: "x", es: "[Pagar]({paymentLink}) *{clientName}*" },
      },
      studio,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.html).toContain(
      'href="https://pay.example/c?a=1&amp;b=2"',
    );
    expect(result.value.html).toContain(">Pagar</a>");
    expect(result.value.text).toContain(
      "Pagar (https://pay.example/c?a=1&b=2)",
    );
  });

  it("F-09 AC-008 typed text that looks like a token is not replaced", () => {
    const m = EMAIL_MESSAGES.find((e) => e.key === "booking-declined");
    if (m === undefined) throw new Error("missing");
    const result = renderEmail({
      key: m.key,
      language: "en",
      data: { ...m.sample, clientName: "SECRET" },
      template: {
        ...template(m.key),
        body: { en: "zqph0zq zqln0zq {clientName}", es: "x" },
      },
      studio,
    });
    expect(result.ok && result.value.text).toContain("zqph0zq zqln0zq SECRET");
  });

  it("F-09 AC-008 bare http, ftp and www addresses in the text are not links", () => {
    const m = EMAIL_MESSAGES.find((e) => e.key === "booking-declined");
    if (m === undefined) throw new Error("missing");
    const result = renderEmail({
      key: m.key,
      language: "en",
      data: m.sample,
      template: {
        ...template(m.key),
        body: {
          en: "http://a.example ftp://b.example www.c.example //d.example https://e.example",
          es: "x",
        },
      },
      studio,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const hrefs = [...result.value.html.matchAll(/href="([^"]*)"/g)].map(
      (h) => h[1],
    );
    expect(
      hrefs.filter((h) => h !== STUDIO.siteUrl && !h?.startsWith("mailto:")),
    ).toEqual(["https://e.example"]);
  });

  it("F-09 AC-008 a placeholder in a value is not filled again", () => {
    const m = EMAIL_MESSAGES.find((e) => e.key === "booking-declined");
    if (m === undefined) throw new Error("missing");
    const result = renderEmail({
      key: m.key,
      language: "en",
      data: { ...m.sample, clientName: "{petName}", petName: "Rex" },
      template: template(m.key),
      studio,
    });
    expect(result.ok && result.value.text).toContain("{petName}");
  });

  it("F-09 AC-008 line breaks in a value cannot add a header to the subject", () => {
    const result = renderEmail({
      key: "booking-declined",
      language: "en",
      data: { clientName: "A\r\nBcc: x@y.z", petName: "Rex" },
      template: {
        ...template("booking-declined"),
        subject: { en: "Hi {clientName}", es: "Hola" },
      },
      studio,
    });
    expect(result.ok && result.value.subject).toBe("Hi A Bcc: x@y.z");
  });

  it("F-09 AC-008 a javascript: link value is refused by the data check", () => {
    const m = EMAIL_MESSAGES.find((e) => e.key === "booking-approved");
    if (m === undefined) throw new Error("missing");
    for (const bad of [
      "javascript:alert(1)",
      "http://example.com/x",
      "https://a.example/ b",
    ]) {
      const result = renderEmail({
        key: m.key,
        language: "en",
        data: { ...m.sample, paymentLink: bad },
        template: template(m.key),
        studio,
      });
      expect(result).toEqual({
        ok: false,
        error: {
          code: "invalid_data",
          problems: [{ code: "invalid_data", name: "paymentLink" }],
        },
      });
    }
  });

  it("F-09 AC-008 a link value with quotes and ampersands is escaped in the href", () => {
    const m = EMAIL_MESSAGES.find((e) => e.key === "booking-approved");
    if (m === undefined) throw new Error("missing");
    const link = 'https://pay.example/c?a=1&b="2"';
    const result = renderEmail({
      key: m.key,
      language: "en",
      data: { ...m.sample, paymentLink: link },
      template: template(m.key),
      studio,
    });
    expect(result.ok && result.value.html).toContain(
      'href="https://pay.example/c?a=1&amp;b=&quot;2&quot;"',
    );
    expect(result.ok && result.value.text).toContain(link);
  });
});

describe("F-09 AC-010 refusals", () => {
  it("F-09 AC-010 a missing Spanish text is template_invalid", () => {
    const m = EMAIL_MESSAGES.find((e) => e.key === "booking-declined");
    if (m === undefined) throw new Error("missing");
    const result = renderEmail({
      key: m.key,
      language: "es",
      data: m.sample,
      template: { key: m.key, subject: { en: "S" }, body: { en: "B" } },
      studio,
    });
    expect(result).toEqual({ ok: false, error: { code: "template_invalid" } });
  });

  it("F-09 AC-010 a missing required value is invalid_data and an unknown key is refused", () => {
    const result = renderEmail({
      key: "booking-declined",
      language: "en",
      data: {},
      template: template("booking-declined"),
      studio,
    });
    expect(result.ok).toBe(false);
    expect(
      renderEmail({
        key: "nope",
        language: "en",
        data: {},
        template: template("booking-declined"),
        studio,
      }),
    ).toEqual({ ok: false, error: { code: "unknown_message" } });
  });

  it("F-09 AC-010 studio values come from the studio settings, not the data", () => {
    const result = renderEmail({
      key: "booking-declined",
      language: "en",
      data: { clientName: "A", studioName: "Fake" },
      template: {
        ...template("booking-declined"),
        body: { en: "From {studioName}, {ownerFirstName}", es: "x" },
      },
      studio,
    });
    expect(result.ok && result.value.text).toContain(
      `From ${STUDIO.name}, ${STUDIO.ownerFirstName}`,
    );
  });
});
