import { describe, expect, it } from "vitest";
import {
  buildEmailTemplateDocument,
  validateEmailTemplateDocument,
  validateEmailTemplateInput,
} from "../src";

const client = {
  key: "booking-received",
  subject: { en: "We got it", es: "Lo recibimos" },
  body: { en: "Hi {clientName}", es: "Hola {clientName}" },
};
const studio = {
  key: "new-booking-request",
  subject: { en: "New request" },
  body: { en: "A request came in" },
};
const NOW = new Date("2026-12-10T10:00:00Z");

function code(input: unknown) {
  const result = validateEmailTemplateInput(input);
  return result.ok ? "ok" : [result.error.code, ...(result.error.path ?? [])];
}

describe("F-09 AC-002 the email template schemas", () => {
  it("F-09 AC-002 accepts a client and a studio template", () => {
    expect(code(client)).toBe("ok");
    expect(code(studio)).toBe("ok");
  });

  it.each([
    ["an unknown key", { ...client, key: "nope" }, ["unknown_id", "key"]],
    [
      "an empty subject",
      { ...client, subject: { en: "  ", es: "x" } },
      ["required", "subject", "en"],
    ],
    [
      "an empty body",
      { ...client, body: { en: "x", es: "" } },
      ["required", "body", "es"],
    ],
    [
      "a subject with a line break",
      { ...client, subject: { en: "a\nb", es: "x" } },
      ["invalid_text", "subject", "en"],
    ],
    [
      "a subject over 150 characters",
      { ...client, subject: { en: "a".repeat(151), es: "x" } },
      ["too_long", "subject", "en"],
    ],
    [
      "a body over 20 000 characters",
      { ...client, body: { en: "a".repeat(20_001), es: "x" } },
      ["too_long", "body", "en"],
    ],
    [
      "a client message without Spanish",
      { ...client, body: { en: "x" } },
      ["required", "body", "es"],
    ],
    [
      "a studio message with a Spanish text",
      { ...studio, subject: { en: "x", es: "y" } },
      ["unknown_field", "subject", "es"],
    ],
    [
      "a missing body",
      { key: client.key, subject: client.subject },
      ["required", "body"],
    ],
  ])("F-09 AC-002 rejects %s", (_name, input, expected) => {
    expect(code(input)).toEqual(expected);
  });

  it("F-09 AC-002 accepts the limits exactly", () => {
    expect(
      code({
        ...client,
        subject: { en: "a".repeat(150), es: "x" },
        body: { en: "a".repeat(20_000), es: "x" },
      }),
    ).toBe("ok");
  });

  it("F-09 AC-002 never puts the text in the error", () => {
    const result = validateEmailTemplateInput({
      ...client,
      subject: { en: "secret\nline", es: "x" },
    });
    expect(JSON.stringify(result)).not.toContain("secret");
  });

  it("F-09 AC-002 builds and validates a document", () => {
    const built = buildEmailTemplateDocument(client, NOW);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.value).toMatchObject({
      id: "booking-received",
      type: "emailTemplate",
      updatedAt: "2026-12-10T10:00:00.000Z",
    });
    expect(validateEmailTemplateDocument(built.value).ok).toBe(true);
    expect(
      validateEmailTemplateDocument({ ...built.value, id: "other" }).ok,
    ).toBe(false);
    expect(
      validateEmailTemplateDocument({ ...built.value, type: "x" }).ok,
    ).toBe(false);
    expect(buildEmailTemplateDocument({ ...client, key: "nope" }, NOW).ok).toBe(
      false,
    );
  });
});
