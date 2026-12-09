import type { Metadata } from "next";
import { requireAdminPage } from "../../../../../auth/guard";
import { AddReferrerForm } from "../../../../../components/admin/referrals/referrer-form";
import { adminTranslator } from "../../../../../i18n/admin";

const t = adminTranslator();

export const metadata: Metadata = {
  title: t("Metadata.title", { page: t("Referrals.form.title") }),
};

// Adding a referrer at `/admin/referrals/new` (F-13 AC-012, AC-013, AC-015;
// screens 04 and 05): the referrer form, empty.
export default async function NewReferrerPage() {
  const session = await requireAdminPage("/admin/referrals/new");
  if (session.status !== "admin") return null;
  return <AddReferrerForm />;
}
