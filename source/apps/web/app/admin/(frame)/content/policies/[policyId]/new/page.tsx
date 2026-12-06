import { suggestNextVersion } from "@wcs/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import styles from "../../../../../../../components/admin/content/content.module.css";
import { NewDraftForm } from "../../../../../../../components/admin/content/new-draft-form";
import { policyPage } from "../../../../../../../components/admin/content/policy-versions";
import { adminTranslator } from "../../../../../../../i18n/admin";

type NewDraftProps = { params: Promise<{ policyId: string }> };

const t = adminTranslator();

export const metadata: Metadata = {
  title: t("Metadata.title", { page: t("Policies.newDraft") }),
};

// A new draft (F-08 AC-034, screen 15); nothing published, nothing to copy: 404.
export default function NewDraftPage({ params }: NewDraftProps) {
  const title = (policy: string) => t("Policies.newDraftTitle", { policy });
  return policyPage(params, { path: "/new", title }, (versions, name) => {
    const published = versions.find((v) => v.status === "published");
    if (published === undefined) notFound();
    const suggested = suggestNextVersion(published.version);
    return (
      <>
        <p className={styles.intro}>
          {t("Policies.newDraftIntro", { version: published.version })}
        </p>
        <NewDraftForm
          policyName={name}
          published={published}
          suggested={suggested.ok ? suggested.value : ""}
        />
      </>
    );
  });
}
