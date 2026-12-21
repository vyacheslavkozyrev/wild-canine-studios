import { STUDIO, validatePolicyFrontMatter } from "@wcs/core";
import { SEED_CONTENT_DIR, splitSeedFile } from "@wcs/server";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { renderMarkdown } from "../site/markdown";
import en from "../messages/en.json";
import es from "../messages/es.json";
import { policyIds, type PolicyId } from "../site/pages";
import { seedText } from "./content-helpers";

const webDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const contentDir = SEED_CONTENT_DIR;
const documentsDir = join(webDir, "..", "..", "..", "spec", "documents");

const placeholderTags = {
  en: en.Prose.placeholderTag,
  es: es.Prose.placeholderTag,
} as const;

type Locale = keyof typeof placeholderTags;

function policyFile(locale: string, id: string): string {
  return join(contentDir, locale, "policies", `${id}.md`);
}

/**
 * The problem with a policy file's front matter, naming the file and the
 * field (AC-023), or `undefined` when the `core` schema accepts it.
 */
function frontMatterProblem(
  file: string,
  frontMatter: Readonly<Record<string, string>>,
): string | undefined {
  const result = validatePolicyFrontMatter(frontMatter);
  if (result.ok) return undefined;
  const field = result.error.path?.join(".") ?? "";
  return `${file}: front matter field "${field}" is ${result.error.code}`;
}

function frontMatterOf(locale: string, id: string) {
  return splitSeedFile(readFileSync(policyFile(locale, id), "utf8"))
    .frontMatter;
}

/** The rendered text of a policy as a page in the language shows it. */
function renderedText(id: PolicyId, locale: Locale = "en"): HTMLElement {
  const body = seedText(locale, `policies/${id}`, { email: STUDIO.email });
  const root = document.createElement("div");
  root.innerHTML = renderMarkdown(body, {
    placeholderTag: placeholderTags[locale],
  });
  return root;
}

function marks(root: HTMLElement, kind: "placeholder" | "blank"): string[] {
  return [...root.querySelectorAll(`[data-mark="${kind}"]`)].map(
    (element) => element.textContent ?? "",
  );
}

/** The numbers a policy text states, sorted, so translations can be compared. */
function numbersIn(root: HTMLElement): string[] {
  return (root.textContent?.match(/\d+(?:\.\d+)?/g) ?? []).sort();
}

describe("F-06 AC-023 front matter of the English policy files", () => {
  it.each(policyIds)(
    "F-06 AC-023 en/policies/%s.md exists and its front matter passes the core schema",
    (id) => {
      expect(existsSync(policyFile("en", id))).toBe(true);
      const file = `en/policies/${id}.md`;
      expect(frontMatterProblem(file, frontMatterOf("en", id))).toBeUndefined();
    },
  );

  it.each(policyIds)(
    "F-06 AC-023 en/policies/%s.md is reviewed v0.1 of 2026-12-02, titled as the policy's link",
    (id) => {
      expect(frontMatterOf("en", id)).toEqual({
        title: en.Pages.policies[id],
        version: "v0.1",
        status: "reviewed",
        updated: "2026-12-02",
      });
    },
  );

  const valid = {
    title: "Sample policy",
    version: "v0.1",
    status: "draft",
    updated: "2026-12-02",
  };

  it.each([
    ["a missing title", { ...valid, title: undefined }, "title", "required"],
    ["an empty title", { ...valid, title: " " }, "title", "required"],
    [
      "a missing version",
      { ...valid, version: undefined },
      "version",
      "required",
    ],
    [
      "a version without v",
      { ...valid, version: "0.1" },
      "version",
      "invalid_version",
    ],
    ["a missing status", { ...valid, status: undefined }, "status", "required"],
    [
      "an unknown status",
      { ...valid, status: "final" },
      "status",
      "invalid_status",
    ],
    ["a missing date", { ...valid, updated: undefined }, "updated", "required"],
    [
      "an invalid date",
      { ...valid, updated: "2026-13-02" },
      "updated",
      "invalid_date",
    ],
  ])(
    "F-06 AC-023 a file with %s fails naming the file and the field",
    (_, sample, field, code) => {
      const frontMatter = Object.fromEntries(
        Object.entries(sample).filter(([, value]) => value !== undefined),
      ) as Record<string, string>;
      expect(frontMatterProblem("en/policies/sample.md", frontMatter)).toBe(
        `en/policies/sample.md: front matter field "${field}" is ${code}`,
      );
    },
  );
});

describe("F-06 AC-022 AC-027 the English policy texts", () => {
  it.each(policyIds)(
    "F-06 AC-027 en/policies/%s.md renders with no raw bracket and no unfilled field",
    (id) => {
      const text = renderedText(id).textContent ?? "";
      expect(text.trim()).not.toBe("");
      expect(text).not.toMatch(/[[\]{}]/);
    },
  );

  it("F-06 AC-027 the owner's items are named placeholders", () => {
    expect(marks(renderedText("privacy"), "placeholder")).toEqual([
      "Placeholder: retention period, proposed up to 3 years after the session",
      "Placeholder: retention period, proposed up to 7 years",
      "Placeholder: phone",
    ]);
    expect(marks(renderedText("gallery"), "placeholder")).toEqual([
      "Placeholder: Instagram handle",
    ]);
  });

  it("F-06 AC-027 the photo release's signing blanks are blanks", () => {
    expect(marks(renderedText("release"), "blank")).toEqual([
      "full name",
      "date",
      "partner or shelter name",
      "child's first name(s)",
      "full name",
      "date",
    ]);
  });

  it("F-06 AC-022 the email is the studio settings' address, linked", () => {
    for (const id of ["release", "gallery", "terms", "privacy"] as const) {
      const link = renderedText(id).querySelector(
        `a[href="mailto:${STUDIO.email}"]`,
      );
      expect(link?.textContent, id).toBe(STUDIO.email);
    }
  });

  it.each<[PolicyId, string]>([
    [
      "booking",
      "When your request is approved, you pay a $20 deposit online to confirm the booking.",
    ],
    [
      "booking",
      "You may reschedule once, at no cost, if you tell us at least 48 hours before the session.",
    ],
    ["booking", "Your gallery is ready within 7 days of the session."],
    [
      "rules",
      "Dogs stay leashed wherever the law or the location requires it.",
    ],
    [
      "liability",
      "Draft wording; the attorney decides what is enforceable in Illinois.",
    ],
    [
      "liability",
      "the studio's total liability for any claim about a session or its photos is limited to the amount you paid for that session.",
    ],
    ["release", "Do not publish any photo."],
    [
      "gallery",
      "Your gallery is open for 60 days from the day it is published.",
    ],
    ["gallery", "Restoring costs $20 and is not guaranteed"],
    ["reviews", "We publish positive and negative reviews alike"],
    ["terms", "These terms are governed by the laws of the State of Illinois."],
    ["privacy", "We never sell personal information."],
    ["privacy", "Session photos: the gallery is open for 60 days"],
  ])(
    "F-06 AC-022 en/policies/%s.md says the v0.1 text, numbers literal: %s",
    (id, sentence) => {
      const text = (renderedText(id).textContent ?? "").replace(/\s+/g, " ");
      expect(text).toContain(sentence);
    },
  );

  it("F-06 AC-022 the photo release states the version of its front matter", () => {
    const text = (renderedText("release").textContent ?? "").replace(
      /\s+/g,
      " ",
    );
    expect(text).toContain(
      `Text version: ${frontMatterOf("en", "release").version}`,
    );
  });

  it("F-06 AC-022 the privacy policy keeps its table", () => {
    const rows = renderedText("privacy").querySelectorAll("table tbody tr");
    expect(rows).toHaveLength(8);
  });
});

describe("F-06 AC-023 AC-034 the Spanish policy files", () => {
  it.each(policyIds)(
    "F-06 AC-023 es/policies/%s.md exists and its front matter passes the core schema",
    (id) => {
      expect(existsSync(policyFile("es", id))).toBe(true);
      const file = `es/policies/${id}.md`;
      expect(frontMatterProblem(file, frontMatterOf("es", id))).toBeUndefined();
    },
  );

  it.each(policyIds)(
    "F-06 AC-023 es/policies/%s.md has the English file's version, status and updated, titled as the Spanish link",
    (id) => {
      const english = frontMatterOf("en", id);
      expect(frontMatterOf("es", id)).toEqual({
        title: es.Pages.policies[id],
        version: english.version,
        status: english.status,
        updated: english.updated,
      });
    },
  );

  it.each(policyIds)(
    "F-06 AC-034 es/policies/%s.md is a Spanish text, not the English one",
    (id) => {
      const spanish = renderedText(id, "es").textContent ?? "";
      expect(spanish.trim()).not.toBe("");
      expect(spanish).not.toBe(renderedText(id).textContent ?? "");
    },
  );

  it.each(policyIds)(
    "F-06 AC-027 es/policies/%s.md renders with no raw bracket and no unfilled field",
    (id) => {
      expect(renderedText(id, "es").textContent ?? "").not.toMatch(/[[\]{}]/);
    },
  );

  it.each(policyIds)(
    "F-06 AC-027 es/policies/%s.md has as many placeholders and blanks as the English",
    (id) => {
      for (const kind of ["placeholder", "blank"] as const) {
        expect(marks(renderedText(id, "es"), kind), kind).toHaveLength(
          marks(renderedText(id), kind).length,
        );
      }
    },
  );

  it("F-06 AC-022 the Spanish texts link the studio settings' email", () => {
    for (const id of ["release", "gallery", "terms", "privacy"] as const) {
      const link = renderedText(id, "es").querySelector(
        `a[href="mailto:${STUDIO.email}"]`,
      );
      expect(link?.textContent, id).toBe(STUDIO.email);
    }
  });

  it("F-06 AC-022 the Spanish photo release states the version of its front matter", () => {
    const text = (renderedText("release", "es").textContent ?? "").replace(
      /\s+/g,
      " ",
    );
    expect(text).toContain(
      `Versión del texto: ${frontMatterOf("es", "release").version}`,
    );
  });

  it.each(policyIds)(
    "F-06 AC-022 AC-034 es/policies/%s.md keeps every item, label, link, table row and number of the English",
    (id) => {
      const [english, spanish] = [renderedText(id), renderedText(id, "es")];
      for (const selector of ["li", "strong", "a", "table tbody tr"]) {
        expect(spanish.querySelectorAll(selector), selector).toHaveLength(
          english.querySelectorAll(selector).length,
        );
      }
      expect(numbersIn(spanish)).toEqual(numbersIn(english));
    },
  );
});

describe("F-06 AC-033 the documents point to the policy files", () => {
  const policies = readFileSync(join(documentsDir, "policies.md"), "utf8");
  const features = readFileSync(join(documentsDir, "features.md"), "utf8");

  it("F-06 AC-022 AC-033 policies.md keeps the status line, the index and §9, not the texts", () => {
    expect(policies).toMatch(/^Status: \*\*draft v0\.1 \(2026-12-02\)/m);
    expect(policies).toContain("## 9. Notes for the attorney");
    expect(policies).not.toMatch(/^## [1-8]\. /m);
    expect(policies).not.toContain("**Requesting a session.**");
    expect(policies).not.toContain("I am not paid for the use of the photos.");
  });

  it("F-06 AC-033 policies.md points to every policy file", () => {
    expect(policies).toContain("policy versions in the database");
    expect(policies).toContain(
      "`source/packages/server/seed/content/en/policies/<id>.md`",
    );
    expect(policies).toContain("`seed/content/es/policies/<id>.md`");
    for (const id of policyIds) {
      expect(policies, id).toMatch(
        new RegExp(`\\| \`${id}\\.md\` +\\| \`/policies/${id}\` +\\|`),
      );
    }
  });

  it("F-06 AC-033 features.md F-06 points to the policy files", () => {
    const entry = features.slice(
      features.indexOf("### F-06"),
      features.indexOf("### F-08"),
    );
    expect(entry).toContain(
      "`source/packages/server/seed/content/en/policies/<id>.md`",
    );
    expect(entry).toContain("`seed/content/es/policies/<id>.md`");
  });
});
