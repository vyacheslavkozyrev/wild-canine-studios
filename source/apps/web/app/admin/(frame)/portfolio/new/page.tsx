import type { Metadata } from "next";
import { requireAdminPage } from "../../../../../auth/guard";
import { PhotoForm } from "../../../../../components/admin/portfolio/photo-form";
import { adminTranslator } from "../../../../../i18n/admin";

const t = adminTranslator();

export const metadata: Metadata = {
  title: t("Metadata.title", { page: t("Portfolio.add") }),
};

// Adding a photo at `/admin/portfolio/new` (F-10 AC-021 to AC-024, AC-038;
// screens 11 to 14 and 19): the photo form, empty.
export default async function NewPhotoPage() {
  const session = await requireAdminPage("/admin/portfolio/new");
  if (session.status !== "admin") return null;
  return <PhotoForm />;
}
