import { sessionMonth } from "@wcs/core";
import type { Metadata } from "next";
import { requireAdminPage } from "../../../../auth/guard";
import { SessionsPage } from "../../../../components/admin/sessions/sessions-page";
import { adminTranslator } from "../../../../i18n/admin";
import { storedSessions } from "../../../../site/content";

const t = adminTranslator();

export const metadata: Metadata = {
  title: t("Metadata.title", { page: t("Sections.sessions") }),
};

interface SessionsProps {
  searchParams: Promise<{ month?: string | string[] }>;
}

// The Sessions section at `/admin/sessions` (F-34 AC-012, AC-013, AC-017),
// read fresh with the clock of the request; `?month=YYYY-MM` picks the month,
// anything else is the current one.
export default async function AdminSessionsPage({
  searchParams,
}: SessionsProps) {
  const session = await requireAdminPage("/admin/sessions");
  if (session.status !== "admin") return null;
  const asked = (await searchParams).month;
  const now = new Date();
  const result = await storedSessions(true, asked, now);
  return (
    <SessionsPage
      result={result}
      month={sessionMonth(asked, now)}
      current={sessionMonth(undefined, now)}
    />
  );
}
