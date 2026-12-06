import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { adminSession, safeReturnTo } from "../../../auth/guard";
import { NotConfigured } from "../../../components/admin/not-configured";
import { SignInCard } from "../../../components/admin/sign-in/sign-in-card";
import {
  firstValue,
  signInNotice,
} from "../../../components/admin/sign-in/sign-in-notice";
import { adminTranslator } from "../../../i18n/admin";

interface SignInProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const t = adminTranslator();

export const metadata: Metadata = {
  title: t("Metadata.title", { page: t("SignIn.title") }),
};

// The admin sign-in page (F-08 US-001), the one admin page open without a
// session and without the admin frame: the not-set-up page while a sign-in
// variable is missing (AC-005); a signed-in admin goes on to the page asked
// for, or the dashboard (AC-001, AC-004); everyone else gets the card with
// the message of the `error` or `status` parameter (AC-003, AC-015).
export default async function SignInPage({ searchParams }: SignInProps) {
  const params = await searchParams;
  const session = await adminSession();
  if (session.status === "not_configured") return <NotConfigured />;
  const returnTo = safeReturnTo(firstValue(params.returnTo));
  if (session.status === "admin") redirect(returnTo);
  return (
    <SignInCard
      notice={signInNotice(firstValue(params.error), firstValue(params.status))}
      returnTo={returnTo}
    />
  );
}
