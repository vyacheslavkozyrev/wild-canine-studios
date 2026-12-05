import { STUDIO, validatePolicyFrontMatter } from "@wcs/core";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadContent, splitFrontMatter } from "../content/load";
import { renderMarkdown } from "../content/render";
import en from "../messages/en.json";
import { policyIds, type PolicyId } from "../site/pages";

const webDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const contentDir = join(webDir, "content");
const documentsDir = join(webDir, "..", "..", "..", "spec", "documents");

const options = { placeholderTag: en.Prose.placeholderTag };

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
  return splitFrontMatter(
    readFileSync(policyFile(locale, id), "utf8"),
    `${locale}/policies/${id}.md`,
  ).frontMatter;
}

/** The rendered English text of a policy as a page shows it. */
function renderedText(id: PolicyId): HTMLElement {
  const { body } = loadContent("en", `policies/${id}`, {
    email: STUDIO.email,
  });
  const root = document.createElement("div");
  root.innerHTML = renderMarkdown(body, options);
  return root;
}

function marks(root: HTMLElement, kind: "placeholder" | "blank"): string[] {
  return [...root.querySelectorAll(`[data-mark="${kind}"]`)].map(
    (element) => element.textContent ?? "",
  );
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
    "F-06 AC-023 en/policies/%s.md is draft v0.1 of 2026-12-02, titled as the policy's link",
    (id) => {
      expect(frontMatterOf("en", id)).toEqual({
        title: en.Pages.policies[id],
        version: "v0.1",
        status: "draft",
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
    expect(policies).toContain("`source/apps/web/content/en/policies/");
    expect(policies).toContain("`content/es/policies/<id>.md`");
    for (const id of policyIds) {
      expect(policies, id).toMatch(
        new RegExp(`\\| \`${id}\\.md\` +\\| \`/policies/${id}\` +\\|`),
      );
    }
  });

  it("F-06 AC-033 features.md F-06 points to the policy files", () => {
    const entry = features.slice(
      features.indexOf("### F-06"),
      features.indexOf("### F-07"),
    );
    expect(entry).toContain("`source/apps/web/content/en/policies/<id>.md`");
    expect(entry).toContain("`content/es/policies/<id>.md`");
  });
});
