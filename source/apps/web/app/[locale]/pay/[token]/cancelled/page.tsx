import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { PayNotice } from "../../../../../components/pay/pay-notice";
import { routing } from "../../../../../i18n/routing";
import { payMetadata } from "../../pay-page-shared";

interface ReturnProps {
  params: Promise<{ locale: string; token: string }>;
}

export const dynamic = "force-dynamic";

export function generateMetadata({ params }: ReturnProps): Promise<Metadata> {
  return payMetadata(params);
}

// Where Stripe sends the browser back to: words only. It reads nothing and
// changes nothing; only the verified webhook confirms a payment (F-16 AC-019).
export default async function PayReturnPage({ params }: ReturnProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  return <PayNotice kind="cancelled" />;
}
