import {
  STUDIO,
  validatePolicyFrontMatter,
  type PolicyStatus,
} from "@wcs/core";
import type { PolicyId } from "../site/pages";
import { loadContent, type ValueFields } from "./load";

// The policy texts (F-06 D4, D6): `content/<locale>/policies/<id>.md`, with
// `title`, `version`, `status` and `updated` in the front matter, read when a
// policy page is built. Server code only: it reads the content files.

export interface Policy {
  readonly id: PolicyId;
  /** The file the policy was read from, such as `en/policies/release.md`. */
  readonly file: string;
  readonly title: string;
  readonly version: string;
  readonly status: PolicyStatus;
  /** The date of the version, `YYYY-MM-DD`. */
  readonly updated: string;
  /** The policy's text in Markdown, its value fields filled. */
  readonly body: string;
}

/** Policy texts state their numbers literally (D5): a changed number is a new
 * version. The studio email is their only value field, so any other field in
 * a policy file fails the build. */
const POLICY_VALUES: ValueFields = { email: STUDIO.email };

/** Reads a policy of a language and checks its front matter with the `core`
 * schema; fails naming the file and the field. */
export function loadPolicy(
  locale: string,
  id: PolicyId,
  root?: string,
): Policy {
  const file = `${locale}/policies/${id}.md`;
  const { frontMatter, body } = loadContent(
    locale,
    `policies/${id}`,
    POLICY_VALUES,
    root,
  );
  const result = validatePolicyFrontMatter(frontMatter);
  if (!result.ok) {
    const field = result.error.path?.join(".") ?? "";
    throw new Error(
      `${file}: front matter field "${field}" is ${result.error.code}`,
    );
  }
  return { id, file, ...result.value, body };
}

/**
 * The current version of a policy (F-06 AC-025), for F-15 to record with a
 * signature: the version in the policy's files. The English and Spanish files
 * must carry the same version (D6), so a signature records one version
 * whichever language was signed; fails naming both files when they differ.
 */
export function policyVersion(id: PolicyId, root?: string): string {
  const english = loadPolicy("en", id, root);
  const spanish = loadPolicy("es", id, root);
  if (spanish.version !== english.version) {
    throw new Error(
      `${english.file} is version ${english.version} but ${spanish.file} is ${spanish.version}`,
    );
  }
  return english.version;
}
