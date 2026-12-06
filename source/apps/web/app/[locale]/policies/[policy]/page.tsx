import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { PolicyView } from "../../../../components/policy/policy";
import { loadPolicyText } from "../../../../components/policy/policy-text";
import { routing } from "../../../../i18n/routing";
import { pageMetadata } from "../../../../site/metadata";
import { pageById, policyIds, type PolicyId } from "../../../../site/pages";

interface PolicyProps {
  params: Promise<{ locale: string; policy: string }>;
}

// Rendered on its first request like every page (F-07 AC-019); only the eight
// policies of the D1 list exist, any other address is a 404.
export function generateStaticParams() {
  return [];
}

function isPolicyId(value: string): value is PolicyId {
  return (policyIds as readonly string[]).includes(value);
}

// The locale is checked here too: rendered on demand, `/api/policies/<id>`
// reaches this page with the language `api` until an API route answers it.
async function policyPage(params: PolicyProps["params"]) {
  const { locale, policy } = await params;
  if (!hasLocale(routing.locales, locale) || !isPolicyId(policy)) {
    notFound();
  }
  return { locale, policy, page: pageById(`policies/${policy}`) };
}

export async function generateMetadata({
  params,
}: PolicyProps): Promise<Metadata> {
  const { locale, page } = await policyPage(params);
  return pageMetadata(page, locale);
}

// A policy page (F-06 US-006): the policy's current published version
// (F-07 AC-016); a policy with no published version is a 404.
export default async function PolicyPage({ params }: PolicyProps) {
  const { locale, policy } = await policyPage(params);
  setRequestLocale(locale);
  const text = await loadPolicyText(locale, policy);
  if (text === null) notFound();
  return <PolicyView policy={text} />;
}
