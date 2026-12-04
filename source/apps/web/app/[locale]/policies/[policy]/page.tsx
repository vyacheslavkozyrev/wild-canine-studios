import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { StubPage } from "../../../../components/stub-page";
import { pageMetadata } from "../../../../site/metadata";
import { pageById, policyIds, type PolicyId } from "../../../../site/pages";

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
  return { locale, page: pageById(`policies/${policy}`) };
}

export async function generateMetadata({
  params,
}: PolicyProps): Promise<Metadata> {
  const { locale, page } = await policyPage(params);
  return pageMetadata(page, locale);
}

// A policy page: a stub until F-06 publishes the policy texts (F-05 D1).
export default async function PolicyPage({ params }: PolicyProps) {
  const { locale, page } = await policyPage(params);
  setRequestLocale(locale);
  return <StubPage page={page} />;
}
