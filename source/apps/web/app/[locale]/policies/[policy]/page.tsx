import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { PolicyView } from "../../../../components/policy/policy";
import { loadPolicy } from "../../../../content/policies";
import { pageMetadata } from "../../../../site/metadata";
import { pageById, policyIds, type PolicyId } from "../../../../site/pages";

// Prerendered when the site is built (F-06 AC-029): the build fails if the
// page ever reads the request, so its content files are never read per visit.
export const dynamic = "error";

interface PolicyProps {
  params: Promise<{ locale: string; policy: string }>;
}

// Only the eight policies of the D1 list exist; any other address is a 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return policyIds.map((policy) => ({ policy }));
}

function isPolicyId(value: string): value is PolicyId {
  return (policyIds as readonly string[]).includes(value);
}

async function policyPage(params: PolicyProps["params"]) {
  const { locale, policy } = await params;
  if (!isPolicyId(policy)) {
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

// A policy page (F-06 US-006): the text of `content/<locale>/policies/<id>.md`,
// read when the page is built.
export default async function PolicyPage({ params }: PolicyProps) {
  const { locale, policy } = await policyPage(params);
  setRequestLocale(locale);
  return <PolicyView policy={loadPolicy(locale, policy)} />;
}
