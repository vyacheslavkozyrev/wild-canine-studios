import { describe, expect, it } from "vitest";
import {
  POLICY_IDS,
  compareVersions,
  createDraft,
  currentPolicyVersion,
  discardDraft,
  editDraft,
  isPolicyVersionLabel,
  isUnderLegalReview,
  publishDraft,
  suggestNextVersion,
  validatePolicyVersion,
  type PolicyDraftInput,
  type PolicyVersionDocument,
} from "../src/index";

const EARLIER = "2026-12-01T10:00:00.000Z";
const NOW = "2026-12-05T10:00:00.000Z";

const published: PolicyVersionDocument = {
  id: "booking-v0.1",
  type: "policyVersion",
  policyId: "booking",
  version: "v0.1",
  status: "published",
  legalReview: "pending",
  title: { en: "Booking policy", es: "Política de reservas" },
  body: { en: "# Booking\n\nText.\n", es: "# Reservas\n\nTexto.\n" },
  updatedAt: EARLIER,
  publishedAt: EARLIER,
};

const draft: PolicyVersionDocument = {
  id: "booking-v0.2",
  type: "policyVersion",
  policyId: "booking",
  version: "v0.2",
  status: "draft",
  legalReview: "pending",
  title: { en: "Booking policy", es: "Política de reservas" },
  body: { en: "# Booking\n\nNew text.\n", es: "# Reservas\n\nTexto nuevo.\n" },
  updatedAt: EARLIER,
};

const retired: PolicyVersionDocument = {
  ...published,
  id: "booking-v0.0",
  version: "v0.0",
  status: "retired",
};

const draftInput: PolicyDraftInput = {
  policyId: "booking",
  version: "v0.2",
  legalReview: "pending",
  title: { en: "Booking policy", es: "Política de reservas" },
  body: { en: "# Booking\n\nNew text.\n", es: "# Reservas\n\nTexto nuevo.\n" },
};

/** `base` with the value at `path` replaced, or removed when `undefined`. */
function withField(
  base: Record<string, unknown>,
  path: readonly string[],
  value: unknown,
): Record<string, unknown> {
  const [key, ...rest] = path;
  if (key === undefined) return base;
  if (rest.length > 0) {
    const inner = base[key] as Record<string, unknown>;
    return { ...base, [key]: withField(inner, rest, value) };
  }
  if (value === undefined) {
    return Object.fromEntries(
      Object.entries(base).filter(([name]) => name !== key),
    );
  }
  return { ...base, [key]: value };
}

describe("F-07 policy version document", () => {
  it.each(POLICY_IDS.map((id) => [id]))(
    "F-07 AC-001 accepts the policy %s",
    (policyId) => {
      const input = { ...published, policyId, id: `${policyId}-v0.1` };
      expect(validatePolicyVersion(input)).toEqual({ ok: true, value: input });
    },
  );

  it.each([
    ["a published version", published],
    ["a retired version", retired],
    ["a draft without publishedAt", draft],
    ["a reviewed version", { ...published, legalReview: "reviewed" }],
    [
      "a long version",
      { ...published, id: "booking-v1.10.2", version: "v1.10.2" },
    ],
    [
      "a single-number version",
      { ...published, id: "booking-v2", version: "v2" },
    ],
  ] as const)("F-07 AC-001 accepts %s", (_, input) => {
    expect(validatePolicyVersion(input)).toEqual({ ok: true, value: input });
  });

  it.each([
    [["id"], undefined, "required"],
    [["id"], "booking-v0.2", "unknown_id"],
    [["type"], undefined, "required"],
    [["type"], "pageText", "invalid_document_type"],
    [["policyId"], undefined, "required"],
    [["policyId"], "cancellation", "unknown_id"],
    [["policyId"], "Booking", "unknown_id"],
    [["version"], undefined, "required"],
    [["version"], "0.1", "invalid_version"],
    [["version"], "v", "invalid_version"],
    [["version"], "v0.1-beta", "invalid_version"],
    [["version"], "v1..2", "invalid_version"],
    [["version"], "V1.0", "invalid_version"],
    [["status"], undefined, "required"],
    [["status"], "reviewed", "invalid_status"],
    [["legalReview"], undefined, "required"],
    [["legalReview"], "approved", "invalid_status"],
    [["title"], undefined, "required"],
    [["title", "en"], "", "required"],
    [["title", "es"], "  ", "required"],
    [["body"], undefined, "required"],
    [["body", "en"], "", "required"],
    [["body", "es"], " \n ", "required"],
    [["updatedAt"], undefined, "required"],
    [["updatedAt"], "2026-12-05", "invalid_time"],
    [["publishedAt"], undefined, "required"],
    [["publishedAt"], "yesterday", "invalid_time"],
  ] as const)(
    "F-07 AC-002 refuses %j = %j with %s and the path",
    (path, value, code) => {
      const result = validatePolicyVersion(
        withField({ ...published }, path, value),
      );
      expect(result).toEqual({ ok: false, error: { code, path } });
    },
  );

  it("F-07 AC-002 refuses input that is not an object", () => {
    expect(validatePolicyVersion("booking")).toEqual({
      ok: false,
      error: { code: "required", path: [] },
    });
  });

  it("F-07 AC-002 never puts the refused value in the error", () => {
    const secret = "v-a-value-that-must-not-leak";
    const result = validatePolicyVersion({ ...published, version: secret });
    expect(JSON.stringify(result)).not.toContain(secret);
  });
});

describe("F-07 compareVersions", () => {
  it.each([
    ["v0.1", "v0.2", -1],
    ["v0.2", "v1.0", -1],
    ["v1.0", "v1.10", -1],
    ["v1.9", "v1.10", -1],
    ["v1.10", "v1.9", 1],
    ["v2", "v1.99", 1],
    ["v1.0", "v1.0", 0],
    ["v1", "v1.0", 0],
    ["v1.0.1", "v1.0", 1],
  ] as const)("F-07 AC-003 compares %s with %s as %i", (a, b, sign) => {
    expect(Math.sign(compareVersions(a, b))).toBe(sign);
  });
});

it("F-07 AC-021 isPolicyVersionLabel accepts only labels such as v0.1", () => {
  const labels = ["v0.1", "v2", "0.1", "v0.", "va", "a/b", ""];
  expect(labels.filter(isPolicyVersionLabel)).toEqual(["v0.1", "v2"]);
});

describe("F-07 createDraft", () => {
  it("F-07 AC-003 creates the first draft of a policy", () => {
    expect(createDraft([], { ...draftInput, version: "v0.1" }, NOW)).toEqual({
      ok: true,
      value: {
        ...draftInput,
        id: "booking-v0.1",
        type: "policyVersion",
        version: "v0.1",
        status: "draft",
        updatedAt: NOW,
      },
    });
  });

  it("F-07 AC-003 creates a draft greater than every existing version", () => {
    const result = createDraft([retired, published], draftInput, NOW);
    expect(result).toEqual({
      ok: true,
      value: { ...draft, updatedAt: NOW },
    });
  });

  it("F-07 AC-003 refuses a second draft with draft_exists", () => {
    const result = createDraft(
      [published, draft],
      { ...draftInput, version: "v0.3" },
      NOW,
    );
    expect(result).toEqual({ ok: false, error: { code: "draft_exists" } });
  });

  it.each(["v0.1", "v0.0", "v0.1.0", "v0"])(
    "F-07 AC-003 refuses the version %s with version_not_greater",
    (version) => {
      const result = createDraft(
        [retired, published],
        { ...draftInput, version },
        NOW,
      );
      expect(result).toEqual({
        ok: false,
        error: { code: "version_not_greater", path: ["version"] },
      });
    },
  );

  it("F-07 AC-003 compares only with the versions of the same policy", () => {
    const other = {
      ...published,
      id: "terms-v5.0",
      policyId: "terms" as const,
      version: "v5.0",
    };
    const otherDraft = {
      ...draft,
      id: "terms-v6.0",
      policyId: "terms" as const,
      version: "v6.0",
    };
    const result = createDraft([other, otherDraft], draftInput, NOW);
    expect(result.ok).toBe(true);
  });

  it.each([
    [{ ...draftInput, version: "0.2" }, "invalid_version", ["version"]],
    [
      { ...draftInput, body: { en: "", es: "Texto." } },
      "required",
      ["body", "en"],
    ],
    [
      { ...draftInput, title: { en: "Title", es: " " } },
      "required",
      ["title", "es"],
    ],
  ] as const)(
    "F-07 AC-003 refuses invalid draft input with %#",
    (input, code, path) => {
      expect(createDraft([], input, NOW)).toEqual({
        ok: false,
        error: { code, path },
      });
    },
  );

  it("F-07 AC-003 refuses a time that is not ISO 8601", () => {
    expect(createDraft([], draftInput, "now")).toEqual({
      ok: false,
      error: { code: "invalid_time", path: ["updatedAt"] },
    });
  });
});

describe("F-07 editDraft", () => {
  const changes: PolicyDraftInput = {
    ...draftInput,
    legalReview: "reviewed",
    title: { en: "Booking", es: "Reservas" },
    body: { en: "Edited.", es: "Editado." },
  };

  it("F-07 AC-003 edits a draft's texts and legal review", () => {
    expect(editDraft([published, draft], changes, NOW)).toEqual({
      ok: true,
      value: {
        ...draft,
        legalReview: "reviewed",
        title: changes.title,
        body: changes.body,
        updatedAt: NOW,
      },
    });
  });

  it.each([
    ["published", "v0.1"],
    ["retired", "v0.0"],
  ])(
    "F-07 AC-003 refuses to edit a %s version with not_a_draft",
    (_, version) => {
      const result = editDraft(
        [retired, published, draft],
        { ...changes, version },
        NOW,
      );
      expect(result).toEqual({ ok: false, error: { code: "not_a_draft" } });
    },
  );

  it("F-07 AC-003 refuses a missing version with not_found", () => {
    const result = editDraft([published], changes, NOW);
    expect(result).toEqual({ ok: false, error: { code: "not_found" } });
  });

  it("F-07 AC-003 refuses a version of another policy with not_found", () => {
    const result = editDraft([draft], { ...changes, policyId: "terms" }, NOW);
    expect(result).toEqual({ ok: false, error: { code: "not_found" } });
  });

  it("F-07 AC-003 refuses an empty body", () => {
    const result = editDraft(
      [draft],
      { ...changes, body: { en: "Text.", es: "" } },
      NOW,
    );
    expect(result).toEqual({
      ok: false,
      error: { code: "required", path: ["body", "es"] },
    });
  });
});

describe("F-07 publishDraft", () => {
  it("F-07 AC-003 publishes the draft and retires the previous version", () => {
    expect(
      publishDraft([retired, published, draft], "v0.2", "pending", NOW),
    ).toEqual({
      ok: true,
      value: {
        published: {
          ...draft,
          status: "published",
          updatedAt: NOW,
          publishedAt: NOW,
        },
        retired: { ...published, status: "retired", updatedAt: NOW },
      },
    });
  });

  it("F-07 AC-003 publishes the first version with nothing to retire", () => {
    expect(publishDraft([draft], "v0.2", "pending", NOW)).toEqual({
      ok: true,
      value: {
        published: {
          ...draft,
          status: "published",
          updatedAt: NOW,
          publishedAt: NOW,
        },
      },
    });
  });

  it.each([
    ["published", "v0.1"],
    ["retired", "v0.0"],
  ])(
    "F-07 AC-003 refuses to publish a %s version with not_a_draft",
    (_, version) => {
      expect(
        publishDraft([retired, published, draft], version, "pending", NOW),
      ).toEqual({
        ok: false,
        error: { code: "not_a_draft" },
      });
    },
  );

  it("F-07 AC-003 refuses a missing version with not_found", () => {
    expect(publishDraft([published], "v0.2", "pending", NOW)).toEqual({
      ok: false,
      error: { code: "not_found" },
    });
  });

  it("F-07 AC-004 refuses to publish over more than one published version", () => {
    const second = { ...published, id: "booking-v0.0", version: "v0.0" };
    expect(
      publishDraft([second, published, draft], "v0.2", "pending", NOW),
    ).toEqual({
      ok: false,
      error: { code: "multiple_published" },
    });
  });

  it("F-07 AC-003 never retires a version of another policy", () => {
    const otherPublished = {
      ...published,
      id: "terms-v0.1",
      policyId: "terms" as const,
    };
    expect(
      publishDraft([otherPublished, draft], "v0.2", "pending", NOW),
    ).toEqual({
      ok: true,
      value: {
        published: {
          ...draft,
          status: "published",
          updatedAt: NOW,
          publishedAt: NOW,
        },
      },
    });
  });

  it("F-07 AC-003 refuses a time that is not ISO 8601", () => {
    expect(publishDraft([published, draft], "v0.2", "pending", "now")).toEqual({
      ok: false,
      error: { code: "invalid_time", path: ["updatedAt"] },
    });
  });

  it("F-07 AC-003 never changes the versions it is given", () => {
    const versions = [retired, published, draft];
    const before = JSON.parse(JSON.stringify(versions)) as unknown;
    publishDraft(versions, "v0.2", "pending", NOW);
    expect(versions).toEqual(before);
  });
});

describe("F-07 currentPolicyVersion and isUnderLegalReview", () => {
  it.each([
    ["no versions", [], undefined],
    ["only a draft", [draft], undefined],
    ["only retired versions", [retired], undefined],
    ["one published version", [retired, published, draft], published],
  ] as const)("F-07 AC-004 with %s", (_, versions, expected) => {
    expect(currentPolicyVersion(versions)).toEqual({
      ok: true,
      value: expected,
    });
  });

  it("F-07 AC-004 returns an error code when more than one is published", () => {
    const second = { ...published, id: "booking-v0.0", version: "v0.0" };
    expect(currentPolicyVersion([second, published])).toEqual({
      ok: false,
      error: { code: "multiple_published" },
    });
  });

  it.each([
    ["pending", true],
    ["reviewed", false],
  ] as const)(
    "F-07 AC-004 a version whose legal review is %s is under review: %s",
    (legalReview, expected) => {
      expect(isUnderLegalReview({ ...published, legalReview })).toBe(expected);
    },
  );
});

describe("F-08 publishDraft with the chosen legal review", () => {
  it.each(["pending", "reviewed"] as const)(
    "F-08 AC-041 stores the chosen legal review %s on the published version",
    (legalReview) => {
      expect(
        publishDraft([published, draft], "v0.2", legalReview, NOW),
      ).toEqual({
        ok: true,
        value: {
          published: {
            ...draft,
            status: "published",
            legalReview,
            updatedAt: NOW,
            publishedAt: NOW,
          },
          retired: { ...published, status: "retired", updatedAt: NOW },
        },
      });
    },
  );

  it("F-08 AC-041 replaces the draft's own legal review with the choice", () => {
    const reviewedDraft = { ...draft, legalReview: "reviewed" as const };
    const result = publishDraft([reviewedDraft], "v0.2", "pending", NOW);
    expect(result.ok && result.value.published.legalReview).toBe("pending");
  });

  it.each([
    ["an unknown state", "approved"],
    ["a status", "published"],
    ["another case", "Reviewed"],
    ["an empty text", ""],
    ["a missing value", undefined],
    ["null", null],
    ["a boolean", true],
    ["an array", ["reviewed"]],
  ])("F-08 AC-041 refuses %s with invalid_legal_review", (_, legalReview) => {
    expect(publishDraft([published, draft], "v0.2", legalReview, NOW)).toEqual({
      ok: false,
      error: { code: "invalid_legal_review", path: ["legalReview"] },
    });
  });

  it("F-08 AC-041 never puts the refused legal review in the error", () => {
    const secret = "a-value-that-must-not-leak";
    const result = publishDraft([draft], "v0.2", secret, NOW);
    expect(JSON.stringify(result)).not.toContain(secret);
  });

  it.each([
    ["not_found", [published], "v0.2"],
    ["not_a_draft", [published, draft], "v0.1"],
  ] as const)(
    "F-08 AC-041 reports %s before checking the legal review",
    (code, versions, version) => {
      expect(publishDraft(versions, version, "approved", NOW)).toEqual({
        ok: false,
        error: { code },
      });
    },
  );
});

describe("F-08 discardDraft", () => {
  it("F-08 AC-036 allows discarding a draft and returns it", () => {
    expect(discardDraft([retired, published, draft], "v0.2")).toEqual({
      ok: true,
      value: draft,
    });
  });

  it.each([
    ["a published version", "v0.1", "not_a_draft"],
    ["a retired version", "v0.0", "not_a_draft"],
    ["a missing version", "v0.9", "not_found"],
    ["an empty version", "", "not_found"],
  ] as const)("F-08 AC-036 refuses %s with %s", (_, version, code) => {
    expect(discardDraft([retired, published, draft], version)).toEqual({
      ok: false,
      error: { code },
    });
  });

  it("F-08 AC-036 refuses when the policy has no versions", () => {
    expect(discardDraft([], "v0.2")).toEqual({
      ok: false,
      error: { code: "not_found" },
    });
  });

  it("F-08 AC-036 never changes the versions it is given", () => {
    const versions = [retired, published, draft];
    const before = JSON.parse(JSON.stringify(versions)) as unknown;
    discardDraft(versions, "v0.2");
    expect(versions).toEqual(before);
  });
});

describe("F-08 suggestNextVersion", () => {
  it.each([
    ["v0.1", "v0.2"],
    ["v1.9", "v1.10"],
    ["v2", "v3"],
    ["v0.0", "v0.1"],
    ["v1.10", "v1.11"],
    ["v1.2.3", "v1.2.4"],
    ["v1.09", "v1.10"],
    ["v9", "v10"],
    ["v1.99999999999999999999", "v1.100000000000000000000"],
  ])("F-08 AC-034 suggests %s → %s", (current, next) => {
    expect(suggestNextVersion(current)).toEqual({ ok: true, value: next });
  });

  it.each(["v1.9", "v0.1", "v2"])(
    "F-08 AC-034 the suggestion for %s is greater than it",
    (version) => {
      const next = suggestNextVersion(version);
      expect(next.ok && compareVersions(next.value, version)).toBeGreaterThan(
        0,
      );
    },
  );

  it.each(["", "0.1", "v", "v0.", "v1..2", "V1.0", "v0.1-beta"])(
    "F-08 AC-034 refuses the label %j with invalid_version",
    (label) => {
      expect(suggestNextVersion(label)).toEqual({
        ok: false,
        error: { code: "invalid_version", path: ["version"] },
      });
    },
  );
});
