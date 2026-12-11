import { describe, expect, it } from "vitest";
import {
  escapeHtml,
  fillPlaceholders,
  resolveEmailLanguage,
  singleLine,
  validateEmailData,
} from "../src";

const prod = { allowLocalhost: false };
const link = "https://example.com/sign/abc";

describe("F-09 AC-009 the data rules", () => {
  it("F-09 AC-009 accepts complete data and studio values", () => {
    expect(
      validateEmailData(
        "release-signing-request",
        {
          adultName: "Al",
          clientName: "Jo",
          signingLink: link,
          studioName: "WCS",
        },
        prod,
      ),
    ).toEqual([]);
  });

  it("F-09 AC-009 names a missing required value, absent or blank", () => {
    expect(
      validateEmailData(
        "release-signing-request",
        { adultName: "Al", signingLink: link },
        prod,
      ),
    ).toEqual([{ code: "missing_data", name: "clientName" }]);
    expect(
      validateEmailData(
        "release-signing-request",
        { adultName: "Al", clientName: "  ", signingLink: link },
        prod,
      ),
    ).toEqual([{ code: "missing_data", name: "clientName" }]);
  });

  it("F-09 AC-009 refuses data the message does not allow", () => {
    expect(
      validateEmailData(
        "release-signing-request",
        { adultName: "Al", clientName: "Jo", signingLink: link, bogus: "x" },
        prod,
      ),
    ).toEqual([{ code: "unknown_data", name: "bogus" }]);
  });

  it.each([
    ["javascript:alert(1)"],
    ["data:text/html,x"],
    ["/relative/path"],
    [""],
    ["http://example.com/x"],
    ["https://"],
    ["https://a b.example"],
    ["http://localhost:3000/x"],
  ])("F-09 AC-009 refuses the link %j", (value) => {
    expect(
      validateEmailData(
        "release-signing-request",
        { adultName: "Al", clientName: "Jo", signingLink: value },
        prod,
      ),
    ).toEqual([{ code: "invalid_data", name: "signingLink" }]);
  });

  it("F-09 AC-009 accepts http localhost only when allowed", () => {
    expect(
      validateEmailData(
        "release-signing-request",
        {
          adultName: "Al",
          clientName: "Jo",
          signingLink: "http://localhost:3000/x",
        },
        { allowLocalhost: true },
      ),
    ).toEqual([]);
    expect(
      validateEmailData(
        "release-signing-request",
        {
          adultName: "Al",
          clientName: "Jo",
          signingLink: "http://localhost.evil.example/x",
        },
        { allowLocalhost: true },
      ),
    ).toEqual([{ code: "invalid_data", name: "signingLink" }]);
  });

  it("F-09 AC-009 an unknown key has no rules", () => {
    expect(validateEmailData("nope", { a: "b" }, prod)).toEqual([]);
  });
});

describe("F-09 AC-010 the language", () => {
  it.each([
    ["booking-received", "en", "en"],
    ["booking-received", "es", "es"],
    ["booking-received", "fr", "en"],
    ["booking-received", undefined, "en"],
    ["booking-received", "ES", "en"],
  ])("F-09 AC-010 %s with %j is %s", (key, language, expected) => {
    expect(resolveEmailLanguage(key, language)).toBe(expected);
  });

  it("F-09 AC-010 a studio message is always English", () => {
    expect(resolveEmailLanguage("new-review", "es")).toBe("en");
  });
});

describe("F-09 AC-008 substituting values", () => {
  const hostile = [
    "<script>x</script>",
    "**bold**",
    "[a](https://evil.example)",
    "\n\nBcc: x@y.z",
    "{petName}",
  ];

  it.each(hostile)("F-09 AC-008 escapes %j for HTML", (value) => {
    const out = fillPlaceholders(
      "Hi {clientName}",
      { clientName: value },
      escapeHtml,
    );
    expect(out).not.toContain("<");
    expect(out).toBe(`Hi ${escapeHtml(value)}`);
  });

  it("F-09 AC-008 keeps the value as typed for plain text", () => {
    expect(
      fillPlaceholders("Hi {a}", { a: "**b** <i>" }, (value) => value),
    ).toBe("Hi **b** <i>");
  });

  it("F-09 AC-008 reads a value as text, never as a placeholder", () => {
    expect(
      fillPlaceholders("{a} {b}", { a: "{b}", b: "B" }, (value) => value),
    ).toBe("{b} B");
  });

  it("F-09 AC-008 a subject value has no line break", () => {
    expect(
      fillPlaceholders(
        "Re: {clientName}",
        { clientName: "Jo\r\nBcc: x@y.z z" },
        singleLine,
      ),
    ).toBe("Re: Jo Bcc: x@y.z z");
  });

  it("F-09 AC-008 a name without a value is empty and prototype names are not read", () => {
    expect(fillPlaceholders("a{x}b{constructor}c", {}, escapeHtml)).toBe("abc");
  });

  it("F-09 AC-008 escapes every HTML special character", () => {
    expect(escapeHtml(`&<>"'`)).toBe("&amp;&lt;&gt;&quot;&#39;");
  });
});
