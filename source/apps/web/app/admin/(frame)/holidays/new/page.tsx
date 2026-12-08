import type { Metadata } from "next";
import { requireAdminPage } from "../../../../../auth/guard";
import { AddHolidayForm } from "../../../../../components/admin/holidays/holiday-form";
import { adminTranslator } from "../../../../../i18n/admin";

const t = adminTranslator();

export const metadata: Metadata = {
  title: t("Metadata.title", { page: t("Holidays.addTitle") }),
};

// Adding a holiday date at `/admin/holidays/new` (F-12 AC-010 to AC-012,
// AC-014, AC-015; screens 04, 05 and 09): the date form, empty.
export default async function NewHolidayPage() {
  const session = await requireAdminPage("/admin/holidays/new");
  if (session.status !== "admin") return null;
  return <AddHolidayForm />;
}
