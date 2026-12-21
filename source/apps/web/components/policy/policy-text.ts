import { isUnderLegalReview, type PolicyId } from "@wcs/core";
import { PLACEHOLDER } from "./policy-placeholders";
import { fillValueFields } from "../../site/value-fields";
import type { Locale } from "../../i18n/routing";
import { publishedPolicyVersion, studioSettings } from "../../site/content";

// A policy page's text (F-07 AC-016): the policy's current published version
// in the page's language, never a draft. Policy texts state their numbers
// literally (F-06 D5): the studio email, phone and Instagram handle (from the
// studio settings) are their only value fields, so any other field fails the
// page; an empty phone or handle shows its placeholder mark. Server code only: it reads the database.

export interface PolicyText {
  readonly id: PolicyId;
  /** The name a render error gives the text: the policy's seed file path in
   * this language, such as `en/policies/release.md`, whatever its version. */
  readonly file: string;
  readonly title: string;
  readonly version: string;
  /** The version's `updatedAt`, shown as its date. */
  readonly updatedAt: string;
  /** The legal review banner shows while this is true. */
  readonly underLegalReview: boolean;
  /** The text in Markdown, its value fields filled. */
  readonly body: string;
}

/** The current published version of policy `id` in `locale`, or `null` when
 * the policy has no published version. */
export async function loadPolicyText(
  locale: Locale,
  id: PolicyId,
): Promise<PolicyText | null> {
  const version = await publishedPolicyVersion(id);
  if (version === null) return null;
  const { email, phone, instagramHandle } = await studioSettings();
  const file = `${locale}/policies/${id}.md`;
  return {
    id,
    file,
    title: version.title[locale],
    version: version.version,
    updatedAt: version.updatedAt,
    underLegalReview: isUnderLegalReview(version),
    body: fillValueFields(
      version.body[locale],
      {
        email,
        phone: phone === "" ? PLACEHOLDER[locale].phone : phone,
        instagram:
          instagramHandle === ""
            ? PLACEHOLDER[locale].instagram
            : `@${instagramHandle}`,
      },
      file,
    ),
  };
}
