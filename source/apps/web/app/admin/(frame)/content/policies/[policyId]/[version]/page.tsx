import { isPolicyVersionLabel } from "@wcs/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DraftEditor } from "../../../../../../../components/admin/content/draft-editor";
import { PolicyReadOnly } from "../../../../../../../components/admin/content/policy-read-only";
import {
  LegalReviewTag,
  policyPage,
  StatusTag,
} from "../../../../../../../components/admin/content/policy-versions";
import { adminTranslator } from "../../../../../../../i18n/admin";

type VersionProps = { params: Promise<{ policyId: string; version: string }> };

const t = adminTranslator();

export const metadata: Metadata = {
  title: t("Metadata.title", { page: t("Content.policies.title") }),
};

// A policy version (F-08 AC-035; screens 16, 19, 20): a draft opens in the
// editor, a published or retired version read-only; an unknown version 404.
export default async function PolicyVersionPage({ params }: VersionProps) {
  const { version } = await params;
  const label = isPolicyVersionLabel(version);
  return policyPage(
    params,
    {
      path: label ? `/${version}` : "",
      crumb: version,
      title: (policy) => t("Policies.versionTitle", { policy, version }),
      tags: (versions) => {
        const shown = versions.find((v) => v.version === version);
        if (shown === undefined) return null;
        return (
          <>
            <StatusTag version={shown} />
            {shown.status === "draft" ? null : (
              <LegalReviewTag state={shown.legalReview} />
            )}
          </>
        );
      },
    },
    (versions, name) => {
      const shown = label && versions.find((v) => v.version === version);
      if (!shown) notFound();
      return shown.status === "draft" ? (
        <DraftEditor
          draft={shown}
          policyName={name}
          published={
            versions.find((v) => v.status === "published")?.version ?? null
          }
        />
      ) : (
        <PolicyReadOnly version={shown} policyName={name} />
      );
    },
  );
}
