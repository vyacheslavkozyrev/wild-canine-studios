import {
  currentPolicyVersion,
  type Language,
  type PolicyId,
  type PolicyVersionDocument,
} from "@wcs/core";
import type { Repositories } from "../repositories/types.js";

// The published session rules and photo release texts (F-15 AC-002, AC-004).
// Both functions never throw: an unreadable store is `unavailable`.

export interface ReleaseText {
  readonly version: string;
  readonly title: string;
  /** Markdown, in the requested language. */
  readonly body: string;
}

export interface ReleaseTexts {
  readonly rules: ReleaseText;
  readonly release: ReleaseText;
}

/** The versions a request names: the ones the client was shown. */
export interface ShownVersions {
  readonly rules: string;
  readonly release: string;
}

export type ReleaseTextsResult =
  | { readonly ok: true; readonly value: ReleaseTexts }
  | { readonly ok: false; readonly error: { readonly code: "unavailable" } };

export type CurrentTextsResult =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly error: { readonly code: "text_changed" | "unavailable" };
    };

const unavailable = { ok: false, error: { code: "unavailable" } } as const;

async function published(
  repositories: Repositories,
  policyId: PolicyId,
): Promise<PolicyVersionDocument | undefined> {
  const listed = await repositories.policyVersions.list(policyId);
  if (!listed.ok) throw new Error("unavailable");
  const current = currentPolicyVersion(listed.value);
  if (!current.ok || current.value === undefined) {
    throw new Error("unavailable");
  }
  return current.value;
}

async function bothPublished(
  repositories: Repositories,
): Promise<{ rules: PolicyVersionDocument; release: PolicyVersionDocument }> {
  const [rules, release] = await Promise.all([
    published(repositories, "rules"),
    published(repositories, "release"),
  ]);
  if (rules === undefined || release === undefined) {
    throw new Error("unavailable");
  }
  return { rules, release };
}

/** The published rules and release in the page language. */
export async function releaseTexts(
  repositories: Repositories,
  language: Language,
): Promise<ReleaseTextsResult> {
  try {
    const { rules, release } = await bothPublished(repositories);
    const pick = (document: PolicyVersionDocument): ReleaseText => ({
      version: document.version,
      title: document.title[language],
      body: document.body[language],
    });
    return { ok: true, value: { rules: pick(rules), release: pick(release) } };
  } catch {
    return unavailable;
  }
}

/** `text_changed` when a shown version is no longer the published one. */
export async function assertCurrentTexts(
  repositories: Repositories,
  versions: ShownVersions,
): Promise<CurrentTextsResult> {
  try {
    const { rules, release } = await bothPublished(repositories);
    if (
      rules.version !== versions.rules ||
      release.version !== versions.release
    ) {
      return { ok: false, error: { code: "text_changed" } };
    }
    return { ok: true };
  } catch {
    return unavailable;
  }
}
