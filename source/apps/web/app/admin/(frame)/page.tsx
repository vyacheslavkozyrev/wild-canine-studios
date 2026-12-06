import type { Metadata } from "next";
import { ADMIN_ROOT_PATH } from "../../../admin/sections";
import { requireAdminPage } from "../../../auth/guard";
import { Dashboard } from "../../../components/admin/dashboard/dashboard";
import { adminTranslator } from "../../../i18n/admin";
import { ContentReadError, studioSettings } from "../../../site/content";

const t = adminTranslator();

export const metadata: Metadata = {
  title: t("Metadata.title", { page: t("Sections.dashboard") }),
};

/**
 * The owner's first name from the studio settings, or `null` when they
 * cannot be read; the read logs the document type and the code only
 * (F-08 AC-024).
 */
async function ownerFirstName(): Promise<string | null> {
  try {
    return (await studioSettings()).ownerFirstName;
  } catch (error) {
    if (error instanceof ContentReadError) return null;
    throw error;
  }
}

// The admin dashboard at `/admin` (F-08 AC-023, AC-024, screens 03 and 04).
export default async function DashboardPage() {
  const session = await requireAdminPage(ADMIN_ROOT_PATH);
  if (session.status !== "admin") return null;
  return <Dashboard firstName={await ownerFirstName()} />;
}
