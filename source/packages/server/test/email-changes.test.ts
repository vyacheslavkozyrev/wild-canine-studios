import { describe, expect, it } from "vitest";
import {
  createEmailTemplateChanges,
  createEmailTemplateReader,
  createMemoryRepositories,
  type Repositories,
} from "../src/index";
import { launchEmailTemplates } from "../src/seed/email-templates";
import { seedContent } from "../src/seed/seed";

const at = "2026-12-10T09:00:00.000Z";
const later = new Date("2026-12-11T09:00:00.000Z");
const original = launchEmailTemplates().find(
  (t) => t.key === "booking-received",
);
if (original === undefined) throw new Error("fixture");

async function setup(wrap: (r: Repositories) => Repositories = (r) => r) {
  const memory = createMemoryRepositories();
  await seedContent(memory, at);
  const repositories = wrap(memory);
  return {
    memory,
    changes: createEmailTemplateChanges(repositories),
    reader: createEmailTemplateReader(repositories),
  };
}

const edited = {
  ...original,
  subject: { en: "Edited {clientName}", es: "Editado {clientName}" },
};

describe("F-09 AC-021 saving an email template", () => {
  it("F-09 AC-021 writes the template and returns it", async () => {
    const { changes, memory } = await setup();
    const result = await changes.saveEmailTemplate(
      "booking-received",
      edited,
      later,
    );
    expect(result).toMatchObject({
      ok: true,
      value: {
        id: "booking-received",
        subject: edited.subject,
        updatedAt: later.toISOString(),
      },
    });
    const stored = await memory.emailTemplates.get("booking-received");
    expect(stored).toMatchObject({
      ok: true,
      value: { subject: edited.subject },
    });
  });

  it("F-09 AC-021 an unknown key is not_found and writes nothing", async () => {
    const { changes, memory } = await setup();
    const before = await memory.emailTemplates.list();
    expect(await changes.saveEmailTemplate("nope", edited, later)).toEqual({
      ok: false,
      error: { code: "not_found" },
    });
    expect(await memory.emailTemplates.list()).toEqual(before);
  });

  it.each([
    [
      "a blank subject",
      { ...edited, subject: { en: " ", es: "x" } },
      "required",
      ["subject", "en"],
    ],
    [
      "a missing Spanish body",
      { ...edited, body: { en: original.body.en } },
      "required",
      ["body", "es"],
    ],
    [
      "a key that differs",
      { ...edited, key: "delivery" },
      "invalid_input",
      ["key"],
    ],
  ])(
    "F-09 AC-021 refuses %s with its path and code",
    async (_n, input, code, path) => {
      const { changes, memory } = await setup();
      const before = await memory.emailTemplates.get("booking-received");
      expect(
        await changes.saveEmailTemplate("booking-received", input, later),
      ).toEqual({
        ok: false,
        error: { code: "invalid_input", errors: [{ code, path }] },
      });
      expect(await memory.emailTemplates.get("booking-received")).toEqual(
        before,
      );
    },
  );

  it("F-09 AC-021 refuses an unknown placeholder, naming it and not the text", async () => {
    const { changes, memory } = await setup();
    const before = await memory.emailTemplates.get("booking-received");
    const input = {
      ...edited,
      body: { en: `${original.body.en} {nothing}`, es: original.body.es },
    };
    expect(
      await changes.saveEmailTemplate("booking-received", input, later),
    ).toEqual({
      ok: false,
      error: {
        code: "invalid_input",
        errors: [
          {
            code: "unknown_placeholder",
            path: ["body", "en"],
            name: "nothing",
          },
        ],
      },
    });
    expect(await memory.emailTemplates.get("booking-received")).toEqual(before);
  });

  it("F-09 AC-021 reports a failing repository as unavailable", async () => {
    const { changes } = await setup((r) => ({
      ...r,
      emailTemplates: {
        ...r.emailTemplates,
        put: () => Promise.reject(new Error("down")),
      },
    }));
    expect(
      await changes.saveEmailTemplate("booking-received", edited, later),
    ).toEqual({
      ok: false,
      error: { code: "unavailable", documentType: "emailTemplate" },
    });
  });
});

describe("F-09 AC-022 a saved text is seen at once", () => {
  it("F-09 AC-022 a read after the save returns the new text", async () => {
    const { changes, reader } = await setup();
    await changes.saveEmailTemplate("booking-received", edited, later);
    expect(await reader.readEmailTemplate("booking-received")).toMatchObject({
      ok: true,
      value: { subject: edited.subject },
    });
  });

  it("F-09 AC-022 a refused save leaves the read unchanged", async () => {
    const { changes, reader } = await setup();
    await changes.saveEmailTemplate(
      "booking-received",
      { ...edited, subject: { en: "", es: "" } },
      later,
    );
    expect(await reader.readEmailTemplate("booking-received")).toMatchObject({
      ok: true,
      value: { subject: original.subject },
    });
  });
});
