import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminPage } from "../../../../../auth/guard";
import styles from "../../../../../components/admin/content/content.module.css";
import { LegalReviewTag } from "../../../../../components/admin/content/policy-versions";
import { FormFooter } from "../../../../../components/admin/form/form-footer";
import { adminTranslator } from "../../../../../i18n/admin";
import { storedPolicies } from "../../../../../site/content";

const t = adminTranslator();

export const metadata: Metadata = {
  title: t("Metadata.title", { page: t("Content.policies.title") }),
};

// The eight policies with their versions (F-08 AC-033, screen 13).
export default async function PoliciesPage() {
  const session = await requireAdminPage("/admin/content/policies");
  if (session.status !== "admin") return null;
  const policies = await storedPolicies();
  return (
    <>
      <nav aria-label={t("Content.breadcrumb")} className={styles.breadcrumb}>
        <Link href="/admin/content">{t("Sections.content")}</Link>
        <span aria-hidden="true">›</span>
        <span aria-current="page">{t("Content.policies.title")}</span>
      </nav>
      <h1 className={styles.title}>{t("Content.policies.title")}</h1>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">{t("Policies.policy")}</th>
            <th scope="col">{t("Policies.published")}</th>
            <th scope="col">{t("Policies.legalReview")}</th>
            <th scope="col">{t("Policies.draft")}</th>
          </tr>
        </thead>
        <tbody>
          {policies.map(({ policyId, published, draft }) => (
            <tr key={policyId}>
              <th scope="row">
                <Link href={`/admin/content/policies/${policyId}`}>
                  {(published ?? draft)?.title.en}
                </Link>
              </th>
              <td>{published?.version ?? t("Policies.none")}</td>
              <td>
                <LegalReviewTag state={published?.legalReview} />
              </td>
              <td>{draft?.version ?? t("Policies.none")}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <FormFooter backHref="/admin/content" backLabel={t("Studio.back")} />
    </>
  );
}
