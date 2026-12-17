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

describe("F-09 AC-005 the launch texts", () => {
  it("F-09 AC-005 covers all 18 catalog keys, once each", () => {
    expect(templates.map((t) => t.key).sort()).toEqual(
      EMAIL_MESSAGES.map((m) => m.key).sort(),
    );
    expect(templates).toHaveLength(18);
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

describe("F-15 AC-017 AC-023 the release email texts", () => {
  const byKey = (key: string) => {
    const found = templates.find((t) => t.key === key);
    if (found === undefined) throw new Error(`no template ${key}`);
    return found;
  };

  it("F-15 AC-017 the studio notice names the signer and role and carries no choice", () => {
    const notice = byKey("release-signed-notice");
    expect(emailMessage("release-signed-notice")?.recipient).toBe("studio");
    expect(notice.body.es).toBeUndefined();
    expect(notice.body.en).toContain("{signerName}");
    expect(notice.body.en).toContain("{signerRole}");
    expect(notice.body.en).not.toMatch(/choice|releaseSummary|consent/i);
  });

  it.each(["en", "es"] as const)(
    "F-15 AC-023 booking-received says the other adults must sign before the session (%s)",
    (language) => {
      const body = byKey("booking-received").body[language] ?? "";
      expect(body).toContain("{releaseSummary}");
      expect(body).toContain("{adultsCount}");
    },
  );

  it.each(["en", "es"] as const)(
    "F-15 AC-023 release-signing-request asks for the signature before the session (%s)",
    (language) => {
      const body = byKey("release-signing-request").body[language] ?? "";
      expect(body).toContain("{signingLink}");
      expect(body).toMatch(
        language === "en" ? /before the session/ : /antes de la sesión/,
      );
    },
  );

  it.each(["en", "es"] as const)(
    "F-15 AC-015 release-signing-request greets the adult and names the client as the inviter (%s)",
    (language) => {
      const body = byKey("release-signing-request").body[language] ?? "";
      expect(body.split("\n")[0]).toContain("{adultName}");
      expect(body.split("\n")[0]).not.toContain("{clientName}");
      expect(body).toContain("{clientName}");
    },
  );
});

describe("F-16 the booking decision email texts", () => {
  const byKey = (key: string) => {
    const found = templates.find((t) => t.key === key);
    if (found === undefined) throw new Error(`no template ${key}`);
    return found;
  };

  it.each(["en", "es"] as const)(
    "F-16 AC-009 booking-approved carries the pay link, the deadline and the amount (%s)",
    (language) => {
      const body = byKey("booking-approved").body[language] ?? "";
      expect(body).toContain("{paymentLink}");
      expect(body).toContain("{paymentDeadline}");
      expect(body).toContain("{depositAmount}");
      expect(body).toContain("{sessionDate}");
    },
  );

  it("F-16 AC-015 booking-declined takes an optional message placeholder", () => {
    const declined = emailMessage("booking-declined");
    expect(declined?.placeholders.find((p) => p.name === "message")).toEqual({
      name: "message",
      required: false,
      kind: "text",
    });
    for (const language of ["en", "es"] as const) {
      expect(byKey("booking-declined").body[language]).toContain("{message}");
    }
  });

  it.each(["en", "es"] as const)(
    "F-16 AC-031 AC-035 the studio cancellation says the deposit is refunded and names the client, pet and date (%s)",
    (language) => {
      const body = byKey("booking-cancelled-by-studio").body[language] ?? "";
      expect(body).toMatch(language === "en" ? /refunded/ : /reembols/);
      for (const name of ["{clientName}", "{petName}", "{sessionDate}"]) {
        expect(body).toContain(name);
      }
    },
  );

  it.each(["en", "es"] as const)(
    "F-16 AC-035 the client cancellation says the deposit is kept and names the client, pet and date (%s)",
    (language) => {
      const body = byKey("booking-cancelled-by-client").body[language] ?? "";
      expect(body).toMatch(language === "en" ? /deposit is kept/ : /conserva/);
      for (const name of ["{clientName}", "{petName}", "{sessionDate}"]) {
        expect(body).toContain(name);
      }
    },
  );
});
