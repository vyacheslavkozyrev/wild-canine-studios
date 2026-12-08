import type { HolidayDateDocument } from "@wcs/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdminPage } from "../../../../../auth/guard";
import { MessageBand } from "../../../../../components/admin/form/message-band";
import { HolidayDateForm } from "../../../../../components/admin/holidays/holiday-form";
import { ADDED_QUERY } from "../../../../../components/admin/holidays/holiday-paths";
import styles from "../../../../../components/admin/holidays/holidays.module.css";
import { adminTranslator } from "../../../../../i18n/admin";
import {
  ContentReadError,
  storedHolidayDates,
} from "../../../../../site/content";

type HolidayProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const t = adminTranslator();

export const metadata: Metadata = {
  title: t("Metadata.title", { page: t("Sections.holidays") }),
};

/** The date `id` names (or `undefined`), or `null` when the dates can't be
 * read; the failed read is logged by document type and code only. */
async function readDate(
  id: string,
): Promise<HolidayDateDocument | undefined | null> {
  try {
    return (await storedHolidayDates()).find((entry) => entry.id === id);
  } catch (error) {
    if (error instanceof ContentReadError) return null;
    throw error;
  }
}

// A holiday date's page at `/admin/holidays/<id>` (F-12 AC-008, AC-013,
// AC-015; screens 06 and 07), read fresh; an unknown id answers 404 after
// the guard. Opened by the add form with `?added=1`, it says the date was
// added (AC-011).
export default async function HolidayDatePage({
  params,
  searchParams,
}: HolidayProps) {
  const { id } = await params;
  const session = await requireAdminPage(
    `/admin/holidays/${encodeURIComponent(id)}`,
  );
  if (session.status !== "admin") return null;
  const date = await readDate(id);
  if (date === null) {
    return (
      <>
        <h1 className={styles.title}>{t("Sections.holidays")}</h1>
        <div className={styles.message}>
          <MessageBand tone="error">{t("Holidays.unavailable")}</MessageBand>
        </div>
      </>
    );
  }
  if (date === undefined) notFound();
  const added = (await searchParams)[ADDED_QUERY] === "1";
  return <HolidayDateForm date={date} added={added} />;
}
