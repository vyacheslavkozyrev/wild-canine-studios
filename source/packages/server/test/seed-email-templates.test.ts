import { describe, expect, it } from "vitest";
import {
  EMAIL_MESSAGES,
  buildEmailTemplateDocument,
  checkEmailPlaceholders,
  emailMessage,
  validateEmailTemplateInput,
} from "@wcs/core";
import { createMemoryRepositories } from "../src/index";
import { launchEmailTemplates } from "../src/seed/email-templates";
import { seedContent } from "../src/seed/seed";

const now = "2026-12-10T09:00:00.000Z";
const templates = launchEmailTemplates();

const texts = templates.flatMap((template) =>
  (["subject", "body"] as const).flatMap((field) =>
    (["en", "es"] as const).flatMap((language) => {
      const text = template[field][language];
      return text === undefined
        ? []
        : [[`${template.key} ${field} ${language}`, text] as const];
    }),
  ),
);

describe("F-09 AC-005 the launch texts, first part", () => {
  it("F-09 AC-005 covers the 3 studio messages and 4 client messages", () => {
    expect(templates.map((t) => t.key).sort()).toEqual([
      "booking-approved",
      "booking-confirmed-studio",
      "booking-received",
      "new-booking-request",
      "release-copy",
      "release-signing-request",
      "review-submitted",
    ]);
  });

  it.each(templates.map((t) => [t.key, t] as const))(
    "F-09 AC-005 %s passes the schema and the placeholder check",
    (key, template) => {
      expect(validateEmailTemplateInput(template).ok).toBe(true);
      expect(checkEmailPlaceholders(key, template)).toEqual([]);
      const client = emailMessage(key)?.recipient === "client";
      expect(template.body.es !== undefined).toBe(client);
      expect(template.subject.es !== undefined).toBe(client);
    },
  );

  it("F-09 AC-005 every key is in the catalog", () => {
    for (const { key } of templates) {
      expect(EMAIL_MESSAGES.some((m) => m.key === key)).toBe(true);
    }
  });

  it.each(texts)(
    "F-09 AC-005 %s states no price, deposit or period of its own",
    (_name, text) => {
      expect(text).not.toMatch(/\d/);
      expect(text).not.toMatch(/[$€]/);
    },
  );

  it("F-09 AC-005 the Spanish texts address the reader as usted", () => {
    for (const template of templates) {
      const spanish = template.body.es;
      if (spanish === undefined) continue;
      expect(spanish).not.toMatch(/\b(tú|tu|tus|puedes|tienes|escríbenos)\b/i);
      expect(spanish).toMatch(/\b(su|sus|le|usted|puede|tiene|escríbanos)\b/i);
    }
  });

  it("F-09 AC-005 the seed creates the missing templates and keeps an edited one", async () => {
    const repositories = createMemoryRepositories();
    const first = await seedContent(repositories, now);
    expect(first.emailTemplate).toEqual({
      created: templates.length,
      kept: 0,
    });
    const edited = buildEmailTemplateDocument(
      {
        key: "booking-received",
        subject: { en: "Edited", es: "Editado" },
        body: {
          en: "Edited {clientName}",
          es: "Editado {clientName}",
        },
      },
      new Date(now),
    );
    if (!edited.ok) throw new Error("fixture");
    await repositories.emailTemplates.put(edited.value);
    const second = await seedContent(repositories, "2026-12-11T09:00:00.000Z");
    expect(second.emailTemplate).toEqual({
      created: 0,
      kept: templates.length,
    });
    expect(await repositories.emailTemplates.get("booking-received")).toEqual({
      ok: true,
      value: edited.value,
    });
  });
});
