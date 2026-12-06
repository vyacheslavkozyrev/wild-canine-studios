import {
  POLICY_IDS,
  STUDIO_TIME_ZONE,
  type LegalReview,
  type PolicyVersionDocument,
} from "@wcs/core";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { requireAdminPage } from "../../../auth/guard";
import { adminTranslator } from "../../../i18n/admin";
import { storedPolicyVersions } from "../../../site/content";
import { FormFooter } from "../form/form-footer";
import { MessageBand } from "../form/message-band";
import { LeaveLink } from "../form/unsaved-changes";
import formStyles from "../form/form.module.css";
import styles from "./content.module.css";

// A policy's versions, newest first (F-08 AC-033, AC-034; screen 14).

const t = adminTranslator();
// "Dec 5, 2026" in the studio's time zone (screen 14).
const day = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: STUDIO_TIME_ZONE,
});

const POLICIES = "/admin/content/policies";

/** A policy's page at its address plus `path` (screens 14–16, 19): guarded,
 * 404 for an unknown id, with the breadcrumb (ending in `crumb` if given) and
 * the heading (`title` or name) followed by `tags`. The links ask before
 * leaving unsaved edits (AC-050). */
export async function policyPage(
  params: Promise<{ policyId: string }>,
  page: {
    path?: string;
    title?: (name: string) => string;
    crumb?: string;
    tags?: (versions: readonly PolicyVersionDocument[]) => ReactNode;
  },
  content: (
    versions: readonly PolicyVersionDocument[],
    name: string,
  ) => ReactNode,
) {
  const { policyId } = await params;
  const id = POLICY_IDS.find((known) => known === policyId);
  const session = await requireAdminPage(
    id === undefined ? POLICIES : `${POLICIES}/${id}${page.path ?? ""}`,
  );
  if (session.status !== "admin") return null;
  if (id === undefined) notFound();
  const versions = await storedPolicyVersions(id);
  const name =
    (versions.find((v) => v.status === "published") ?? versions[0])?.title.en ??
    "";
  return (
    <>
      <nav aria-label={t("Content.breadcrumb")} className={styles.breadcrumb}>
        <LeaveLink href="/admin/content">{t("Sections.content")}</LeaveLink>
        <span aria-hidden="true">›</span>
        <LeaveLink href={POLICIES}>{t("Content.policies.title")}</LeaveLink>
        <span aria-hidden="true">›</span>
        {page.title ? (
          <LeaveLink href={`${POLICIES}/${id}`}>{name}</LeaveLink>
        ) : (
          <span aria-current="page">{name}</span>
        )}
        {page.crumb === undefined ? null : (
          <>
            <span aria-hidden="true">›</span>
            <span aria-current="page">{page.crumb}</span>
          </>
        )}
      </nav>
      <div className={styles.heading}>
        <h1 className={styles.title}>{page.title?.(name) ?? name}</h1>
        {page.tags?.(versions)}
      </div>
      {content(versions, name)}
    </>
  );
}

/** A version's status tag (screens 14, 16, 19). */
export function StatusTag({ version }: { version: PolicyVersionDocument }) {
  return (
    <span className={`${styles.tag} ${styles[version.status] ?? ""}`}>
      {t(`Policies.${version.status}`)}
    </span>
  );
}

/** "Under legal review" or "Reviewed" (screens 13, 14), else "—". */
export function LegalReviewTag({ state }: { state?: LegalReview }) {
  if (state === undefined) return t("Policies.none");
  return (
    <span className={`${styles.tag} ${styles[state]}`}>
      {t(`Policies.${state}`)}
    </span>
  );
}

export function PolicyVersions(props: {
  readonly versions: readonly PolicyVersionDocument[];
}) {
  const draft = props.versions.find((version) => version.status === "draft");
  const published = props.versions.find((v) => v.status === "published");
  return (
    <>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">{t("Policies.version")}</th>
            <th scope="col">{t("Policies.status")}</th>
            <th scope="col">{t("Policies.legalReview")}</th>
            <th scope="col">{t("Policies.published")}</th>
            <th scope="col">{t("Policies.lastChanged")}</th>
          </tr>
        </thead>
        <tbody>
          {props.versions.map((version) => (
            <tr key={version.id}>
              <th scope="row">
                <Link
                  href={`${POLICIES}/${version.policyId}/${version.version}`}
                >
                  {version.version}
                </Link>
              </th>
              <td>
                <StatusTag version={version} />
              </td>
              <td>
                {version.status === "draft" ? (
                  t("Policies.chosenAtPublish")
                ) : (
                  <LegalReviewTag state={version.legalReview} />
                )}
              </td>
              <td>
                {version.publishedAt === undefined
                  ? t("Policies.none")
                  : day.format(new Date(version.publishedAt))}
              </td>
              <td>{day.format(new Date(version.updatedAt))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {draft === undefined ? null : (
        <MessageBand tone="info">
          {t("Policies.hasDraft", { version: draft.version })}
        </MessageBand>
      )}
      <FormFooter backHref={POLICIES} backLabel={t("Policies.back")}>
        {draft === undefined && published !== undefined ? (
          <Link
            className={formStyles.primary}
            href={`${POLICIES}/${published.policyId}/new`}
          >
            {t("Policies.newDraft")}
          </Link>
        ) : null}
      </FormFooter>
    </>
  );
}
