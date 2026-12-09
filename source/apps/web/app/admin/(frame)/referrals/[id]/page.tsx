import { studioDateOf } from "@wcs/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdminPage } from "../../../../../auth/guard";
import { MessageBand } from "../../../../../components/admin/form/message-band";
import { ADDED_QUERY } from "../../../../../components/admin/referrals/referral-paths";
import { ReferrerPage } from "../../../../../components/admin/referrals/referrer-page";
import styles from "../../../../../components/admin/referrals/referrals.module.css";
import { adminTranslator } from "../../../../../i18n/admin";
import { ContentReadError, storedReferrer } from "../../../../../site/content";

type ReferrerProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const t = adminTranslator();

export const metadata: Metadata = {
  title: t("Metadata.title", { page: t("Sections.referrals") }),
};

function Failure({ message }: { message: string }) {
  return (
    <>
      <h1 className={styles.title}>{t("Sections.referrals")}</h1>
      <div className={styles.message}>
        <MessageBand tone="error">{message}</MessageBand>
      </div>
    </>
  );
}

// A referrer's page at `/admin/referrals/<id>` (F-13 AC-009, AC-010, AC-011,
// AC-014; screens 06 and 07), read fresh; an unknown id answers 404 after the
// guard. Opened by the add form with `?added=1`, it says the referrer was
// added (AC-012).
export default async function ReferrerDetailPage({
  params,
  searchParams,
}: ReferrerProps) {
  const { id } = await params;
  const session = await requireAdminPage(
    `/admin/referrals/${encodeURIComponent(id)}`,
  );
  if (session.status !== "admin") return null;
  let found: Awaited<ReturnType<typeof storedReferrer>>;
  try {
    found = await storedReferrer(id);
  } catch (error) {
    if (error instanceof ContentReadError) {
      return <Failure message={t("Referrals.unavailable")} />;
    }
    throw error;
  }
  if (found.status === "not_found") notFound();
  if (found.status === "cannot_compute") {
    return <Failure message={t("Referrals.detail.cannotCompute")} />;
  }
  const added = (await searchParams)[ADDED_QUERY] === "1";
  const today = studioDateOf(new Date());
  if (!today.ok) return <Failure message={t("Referrals.unavailable")} />;
  return (
    <ReferrerPage detail={found.detail} added={added} today={today.value} />
  );
}
