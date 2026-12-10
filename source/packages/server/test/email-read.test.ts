import { describe, expect, it } from "vitest";
import { EMAIL_MESSAGES } from "@wcs/core";
import {
  createEmailTemplateReader,
  createMemoryRepositories,
  type Repositories,
} from "../src/index";
import { seedContent } from "../src/seed/seed";

const now = "2026-12-10T09:00:00.000Z";

async function seeded(wrap: (r: Repositories) => Repositories = (r) => r) {
  const memory = createMemoryRepositories();
  await seedContent(memory, now);
  return createEmailTemplateReader(wrap(memory));
}

const failing = (r: Repositories): Repositories => ({
  ...r,
  emailTemplates: {
    ...r.emailTemplates,
    list: () => Promise.reject(new Error("down")),
    get: () => Promise.reject(new Error("down")),
  },
});

describe("F-09 AC-006 reading the email templates", () => {
  it("F-09 AC-006 lists the templates in the catalog order", async () => {
    const reader = await seeded();
    const result = await reader.readEmailTemplates();
    if (!result.ok) throw new Error("read");
    expect(result.value.map((t) => t.key)).toEqual(
      EMAIL_MESSAGES.map((m) => m.key),
    );
  });

  it("F-09 AC-006 reads one template by key", async () => {
    const reader = await seeded();
    const result = await reader.readEmailTemplate("booking-received");
    expect(result).toMatchObject({
      ok: true,
      value: { key: "booking-received", type: "emailTemplate" },
    });
  });

  it("F-09 AC-006 answers not_found for a key outside the catalog", async () => {
    const reader = await seeded();
    expect(await reader.readEmailTemplate("nope")).toEqual({
      ok: false,
      error: { code: "not_found", documentType: "emailTemplate" },
    });
  });

  it("F-09 AC-006 answers not_found for a catalog key that is not stored", async () => {
    const reader = createEmailTemplateReader(createMemoryRepositories());
    expect(await reader.readEmailTemplate("booking-received")).toMatchObject({
      ok: false,
      error: { code: "not_found" },
    });
  });

  it("F-09 AC-006 answers unavailable, never a partial list, when the repository fails", async () => {
    const reader = await seeded(failing);
    expect(await reader.readEmailTemplates()).toEqual({
      ok: false,
      error: { code: "unavailable", documentType: "emailTemplate" },
    });
    expect(await reader.readEmailTemplate("booking-received")).toEqual({
      ok: false,
      error: { code: "unavailable", documentType: "emailTemplate" },
    });
  });
});
