import { z } from "zod";
import type { DocumentTime } from "./content-documents.js";
import {
  documentTime,
  documentType,
  markdown,
  missingOr,
  text,
} from "./document-schema.js";
import type { LocalizedText } from "./entities.js";
import { err, ok, type Result } from "./result.js";
import { parseWith } from "./validate.js";

// The policy versions of F-07 (architecture decision 30, D2). A published
// version is never edited: a change is a new draft, and publishing it retires
// the previously published version. The rules are pure: the caller passes the
// versions of one policy and the current time.

/** The eight policies of the site. */
export const POLICY_IDS = [
  "booking",
  "rules",
  "liability",
  "release",
  "gallery",
  "reviews",
  "terms",
  "privacy",
] as const;
export type PolicyId = (typeof POLICY_IDS)[number];

export const POLICY_VERSION_STATUSES = [
  "draft",
  "published",
  "retired",
] as const;
export type PolicyVersionStatus = (typeof POLICY_VERSION_STATUSES)[number];

export const LEGAL_REVIEW_STATES = ["pending", "reviewed"] as const;
export type LegalReview = (typeof LEGAL_REVIEW_STATES)[number];

export interface PolicyVersionDocument {
  /** `<policyId>-<version>`, such as `booking-v0.1`. */
  readonly id: string;
  readonly type: "policyVersion";
  readonly policyId: PolicyId;
  /** `v` followed by numbers, such as `v0.1`. */
  readonly version: string;
  readonly status: PolicyVersionStatus;
  readonly legalReview: LegalReview;
  readonly title: LocalizedText;
  /** Markdown, in each language. */
  readonly body: LocalizedText;
  readonly updatedAt: DocumentTime;
  /** Set when the version is published; required unless it is a draft. */
  readonly publishedAt?: DocumentTime;
}

/** What the owner writes for a draft: everything but its state and times. */
export interface PolicyDraftInput {
  readonly policyId: PolicyId;
  readonly version: string;
  readonly legalReview: LegalReview;
  readonly title: LocalizedText;
  readonly body: LocalizedText;
}

/** The result of a publish: both documents are written together. */
export interface PublishedPolicyVersion {
  readonly published: PolicyVersionDocument;
  /** The previously published version, now retired; absent for the first. */
  readonly retired?: PolicyVersionDocument;
}

const VERSION = /^v\d+(\.\d+)*$/;

/** A version label such as `v0.1`; anything else names no version. */
export function isPolicyVersionLabel(value: string): boolean {
  return VERSION.test(value);
}

export function policyVersionId(policyId: PolicyId, version: string): string {
  return `${policyId}-${version}`;
}

export const policyVersionSchema = z
  .object(
    {
      id: z.string("required"),
      type: documentType("policyVersion"),
      policyId: z.enum(POLICY_IDS, { error: missingOr("unknown_id") }),
      version: z.string("required").regex(VERSION, "invalid_version"),
      status: z.enum(POLICY_VERSION_STATUSES, {
        error: missingOr("invalid_status"),
      }),
      legalReview: z.enum(LEGAL_REVIEW_STATES, {
        error: missingOr("invalid_status"),
      }),
      title: z.object({ en: text, es: text }, "required"),
      body: z.object({ en: markdown, es: markdown }, "required"),
      updatedAt: documentTime,
      publishedAt: documentTime.optional(),
    },
    "required",
  )
  .superRefine((value, ctx) => {
    if (value.id !== policyVersionId(value.policyId, value.version)) {
      ctx.addIssue({ code: "custom", message: "unknown_id", path: ["id"] });
    }
    if (value.status !== "draft" && value.publishedAt === undefined) {
      ctx.addIssue({
        code: "custom",
        message: "required",
        path: ["publishedAt"],
      });
    }
  });

export function validatePolicyVersion(
  input: unknown,
): Result<PolicyVersionDocument> {
  return parseWith(policyVersionSchema, input);
}

function versionNumbers(version: string): number[] {
  return version.slice(1).split(".").map(Number);
}

/**
 * Compares two versions number by number (`v0.2` < `v1.0` < `v1.10`); a
 * missing number counts as 0. Negative when `a` is lower, 0 when equal.
 */
export function compareVersions(a: string, b: string): number {
  const left = versionNumbers(a);
  const right = versionNumbers(b);
  for (let i = 0; i < Math.max(left.length, right.length); i += 1) {
    const difference = (left[i] ?? 0) - (right[i] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

/** The versions of `policyId` only, so a stray document is never matched. */
function ofPolicy(
  versions: readonly PolicyVersionDocument[],
  policyId: PolicyId,
): readonly PolicyVersionDocument[] {
  return versions.filter((version) => version.policyId === policyId);
}

/**
 * A new draft: allowed only while the policy has no draft and when its
 * version is greater than every existing version.
 */
export function createDraft(
  versions: readonly PolicyVersionDocument[],
  input: PolicyDraftInput,
  now: DocumentTime,
): Result<PolicyVersionDocument> {
  const draft = validatePolicyVersion({
    id: policyVersionId(input.policyId, input.version),
    type: "policyVersion",
    policyId: input.policyId,
    version: input.version,
    status: "draft",
    legalReview: input.legalReview,
    title: input.title,
    body: input.body,
    updatedAt: now,
  });
  if (!draft.ok) return draft;
  const existing = ofPolicy(versions, input.policyId);
  if (existing.some((version) => version.status === "draft")) {
    return err("draft_exists");
  }
  if (
    existing.some(
      (version) => compareVersions(input.version, version.version) <= 0,
    )
  ) {
    return err("version_not_greater", ["version"]);
  }
  return draft;
}

/** A draft with new texts and legal review; any other version is refused. */
export function editDraft(
  versions: readonly PolicyVersionDocument[],
  input: PolicyDraftInput,
  now: DocumentTime,
): Result<PolicyVersionDocument> {
  const current = ofPolicy(versions, input.policyId).find(
    (version) => version.version === input.version,
  );
  if (current === undefined) return err("not_found");
  if (current.status !== "draft") return err("not_a_draft");
  return validatePolicyVersion({
    ...current,
    legalReview: input.legalReview,
    title: input.title,
    body: input.body,
    updatedAt: now,
  });
}

/** The draft `version`; any other version is refused (F-08 AC-036). */
function findDraft(
  versions: readonly PolicyVersionDocument[],
  version: string,
): Result<PolicyVersionDocument> {
  const draft = versions.find((candidate) => candidate.version === version);
  if (draft === undefined) return err("not_found");
  if (draft.status !== "draft") return err("not_a_draft");
  return ok(draft);
}

function isLegalReview(value: unknown): value is LegalReview {
  return LEGAL_REVIEW_STATES.some((state) => state === value);
}

/**
 * Publishes the draft `version` at `now` with the legal review the owner
 * chose (F-08 AC-041) and retires the previously published version of the
 * same policy, if any. `versions` are the versions of one policy; a version
 * of another policy is never retired.
 */
export function publishDraft(
  versions: readonly PolicyVersionDocument[],
  version: string,
  legalReview: unknown,
  now: DocumentTime,
): Result<PublishedPolicyVersion> {
  const draft = findDraft(versions, version);
  if (!draft.ok) return draft;
  if (!isLegalReview(legalReview)) {
    return err("invalid_legal_review", ["legalReview"]);
  }
  const current = currentPolicyVersion(
    ofPolicy(versions, draft.value.policyId),
  );
  if (!current.ok) return current;
  const published = validatePolicyVersion({
    ...draft.value,
    status: "published",
    legalReview,
    updatedAt: now,
    publishedAt: now,
  });
  if (!published.ok) return published;
  if (current.value === undefined) return ok({ published: published.value });
  return ok({
    published: published.value,
    retired: { ...current.value, status: "retired", updatedAt: now },
  });
}

/**
 * The draft `version` to delete (F-08 AC-036): only a draft may be discarded;
 * a published or retired version is refused with `not_a_draft`. `versions`
 * are the versions of one policy.
 */
export function discardDraft(
  versions: readonly PolicyVersionDocument[],
  version: string,
): Result<PolicyVersionDocument> {
  return findDraft(versions, version);
}

/**
 * The version suggested for a new draft (F-08 AC-034): the published version
 * with its last number raised by one (`v0.1` → `v0.2`, `v1.9` → `v1.10`,
 * `v2` → `v3`). A label that is not a version is refused.
 */
export function suggestNextVersion(published: string): Result<string> {
  if (!isPolicyVersionLabel(published)) {
    return err("invalid_version", ["version"]);
  }
  return ok(
    published.replace(/\d+$/, (last) => (BigInt(last) + 1n).toString()),
  );
}

/**
 * The one published version of a policy, or `undefined` when none is
 * published. More than one published version is an error, never a choice.
 */
export function currentPolicyVersion(
  versions: readonly PolicyVersionDocument[],
): Result<PolicyVersionDocument | undefined> {
  const published = versions.filter(
    (version) => version.status === "published",
  );
  if (published.length > 1) return err("multiple_published");
  return ok(published[0]);
}

/** True while the version's text waits for the attorney's review. */
export function isUnderLegalReview(version: PolicyVersionDocument): boolean {
  return version.legalReview === "pending";
}
