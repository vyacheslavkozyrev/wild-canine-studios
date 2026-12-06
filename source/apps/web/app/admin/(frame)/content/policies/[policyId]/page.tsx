import type { Metadata } from "next";
import {
  policyPage,
  PolicyVersions,
} from "../../../../../../components/admin/content/policy-versions";
import { adminTranslator } from "../../../../../../i18n/admin";

type PolicyProps = { params: Promise<{ policyId: string }> };

const t = adminTranslator();

export const metadata: Metadata = {
  title: t("Metadata.title", { page: t("Content.policies.title") }),
};

// A policy's versions (F-08 AC-033, AC-034; screen 14).
export default function PolicyPage({ params }: PolicyProps) {
  return policyPage(params, {}, (versions) => (
    <PolicyVersions versions={versions} />
  ));
}
