import { describe, expect, it } from "vitest";
import { EMAIL_MESSAGES } from "@wcs/core";
import { createEmailAdmin } from "../src/index";
import { readersOf, setup } from "./email-send-setup";

const template = (key: string, subject = "Hello {studioName}") => ({
  key,
  subject: { en: subject, es: `ES ${subject}` },
  body: {
    en: "Body {studioName} {clientName}",
    es: "Cuerpo {studioName} {clientName}",
  },
});

async function admin(options: Parameters<typeof setup>[0] = {}) {
  const ctx = await setup(options);
  const repositories = (options.wrap ?? ((r) => r))(ctx.memory);
  return {
    ...ctx,
    admin: createEmailAdmin({
      content: readersOf(repositories).content,
      service: ctx.service,
    }),
  };
}

describe("F-09 AC-023 previewEmail", () => {
  it("F-09 AC-023 renders the given unsaved text in both languages and writes and sends nothing", async () => {
    const { admin: a, sender, memory } = await admin();
    const before = await memory.emailTemplates.get("booking-received");
    const result = await a.previewEmail(
      "booking-received",
      template("booking-received", "Unsaved {studioName}"),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.en?.subject).toContain("Unsaved");
    expect(result.value.es?.subject).toContain("ES Unsaved");
    expect(result.value.en?.html).toContain("Body");
    expect(sender.sent).toHaveLength(0);
    expect(await memory.emailTemplates.get("booking-received")).toEqual(before);
  });

  it("F-09 AC-023 previews a studio message in English only", async () => {
    const key = EMAIL_MESSAGES.find((m) => m.recipient === "studio")?.key ?? "";
    const { admin: a } = await admin();
    const result = await a.previewEmail(key, {
      key,
      subject: { en: "S {studioName}" },
      body: { en: "B {clientName}" },
    });
    expect(key).not.toBe("");
    expect(result.ok && Object.keys(result.value)).toEqual(["en"]);
  });

  it.each([
    ["unknown placeholder", "Hi {nope}", "unknown_placeholder"],
    ["malformed", "Hi {", "malformed_placeholder"],
  ])(
    "F-09 AC-023 returns the %s error in place of a preview",
    async (_n, subject, code) => {
      const { admin: a, sender } = await admin();
      const result = await a.previewEmail(
        "booking-received",
        template("booking-received", subject),
      );
      expect(result.ok).toBe(false);
      if (result.ok || result.error.code !== "invalid_input") {
        throw new Error("expected invalid_input");
      }
      expect(result.error.errors[0]?.code).toBe(code);
      expect(sender.sent).toHaveLength(0);
    },
  );

  it("F-09 AC-023 refuses an unknown key and a key that differs from the text", async () => {
    const { admin: a } = await admin();
    expect(await a.previewEmail("nope", {})).toEqual({
      ok: false,
      error: { code: "not_found" },
    });
    const mismatch = await a.previewEmail(
      "booking-received",
      template("booking-confirmed"),
    );
    expect(mismatch.ok).toBe(false);
  });

  it("F-09 AC-023 reports unavailable when the studio settings cannot be read", async () => {
    const { admin: a } = await admin({
      wrap: (r) => ({
        ...r,
        studioSettings: {
          ...r.studioSettings,
          get: () => Promise.reject(new Error("down")),
        },
      }),
    });
    const result = await a.previewEmail(
      "booking-received",
      template("booking-received"),
    );
    expect(result).toEqual({ ok: false, error: { code: "unavailable" } });
  });
});

describe("F-09 AC-024 sendTestEmail", () => {
  it("F-09 AC-024 sends a client message in English then Spanish to the studio email only", async () => {
    const { admin: a, sender, memory } = await admin();
    const studio = await memory.studioSettings.get();
    if (!studio.ok || studio.value === null) throw new Error("studio");
    expect(await a.sendTestEmail("booking-received")).toEqual({ ok: true });
    expect(sender.sent).toHaveLength(2);
    for (const email of sender.sent) {
      expect(email.to).toBe(studio.value.email);
      expect(email.subject.startsWith("[Test] ")).toBe(true);
    }
    expect(sender.sent[0]?.html).toContain('lang="en"');
    expect(sender.sent[1]?.html).toContain('lang="es"');
  });

  it("F-09 AC-024 sends the saved text, not an unsaved preview", async () => {
    const { admin: a, sender, memory } = await admin();
    await a.previewEmail(
      "booking-received",
      template("booking-received", "Unsaved"),
    );
    await a.sendTestEmail("booking-received");
    expect(sender.sent.every((e) => !e.subject.includes("Unsaved"))).toBe(true);
    expect(await memory.emailTemplates.get("booking-received")).toBeDefined();
  });

  it("F-09 AC-024 sends a studio message once", async () => {
    const key = EMAIL_MESSAGES.find((m) => m.recipient === "studio")?.key ?? "";
    const { admin: a, sender } = await admin();
    expect(await a.sendTestEmail(key)).toEqual({ ok: true });
    expect(sender.sent).toHaveLength(1);
    expect(sender.sent[0]?.subject.startsWith("[Test] ")).toBe(true);
  });

  it("F-09 AC-024 leaves out the attachment of release-copy", async () => {
    const { admin: a, sender } = await admin();
    expect(await a.sendTestEmail("release-copy")).toEqual({ ok: true });
    expect(sender.sent.length).toBeGreaterThan(0);
    for (const email of sender.sent) expect(email.attachments).toEqual([]);
  });

  it("F-09 AC-024 returns the reason of a failure and stops", async () => {
    const { admin: a, sender } = await admin({ connection: "" });
    expect(await a.sendTestEmail("booking-received")).toEqual({
      ok: false,
      reason: "not_configured",
    });
    expect(sender.sent).toHaveLength(0);
  });

  it("F-09 AC-024 reports an unknown key as template_unavailable", async () => {
    const { admin: a } = await admin();
    expect(await a.sendTestEmail("nope")).toEqual({
      ok: false,
      reason: "template_unavailable",
    });
  });
});

describe("F-09 AC-013 AC-024 test option of sendEmail", () => {
  it("F-09 AC-013 AC-024 a test send ignores any given address and goes to the studio email", async () => {
    const { service, sender, memory } = await admin();
    const studio = await memory.studioSettings.get();
    if (!studio.ok || studio.value === null) throw new Error("studio");
    const result = await service.sendEmail({
      key: "booking-received",
      language: "en",
      to: "stranger@example.com",
      data:
        EMAIL_MESSAGES.find((m) => m.key === "booking-received")?.sample ?? {},
      test: true,
    });
    expect(result).toEqual({ ok: true });
    expect(sender.sent).toHaveLength(1);
    expect(sender.sent[0]?.to).toBe(studio.value.email);
  });
});
