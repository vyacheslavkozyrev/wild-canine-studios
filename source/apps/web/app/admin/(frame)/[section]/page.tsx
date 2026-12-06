import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  ADMIN_ROOT_PATH,
  adminSections,
  sectionMessageKey,
} from "../../../../admin/sections";
import { requireAdminPage } from "../../../../auth/guard";
import { NotAvailable } from "../../../../components/admin/dashboard/not-available";
import { adminTranslator } from "../../../../i18n/admin";

interface SectionProps {
  params: Promise<{ section: string }>;
}

const t = adminTranslator();

/** The section not built yet at `/admin/<id>`, if `id` names one. */
function unbuiltSection(id: string) {
  return adminSections.find(
    (section) => !section.built && section.path === `${ADMIN_ROOT_PATH}/${id}`,
  );
}

export async function generateMetadata({
  params,
}: SectionProps): Promise<Metadata> {
  const section = unbuiltSection((await params).section);
  if (section === undefined) return {};
  return {
    title: t("Metadata.title", { page: t(sectionMessageKey(section.id)) }),
  };
}

// One page for each section later features build (F-08 AC-018, D2, screen
// 06); any other path answers 404, after the guard, so a visitor with no
// session learns nothing of the admin area's paths (AC-008).
export default async function SectionPage({ params }: SectionProps) {
  const section = unbuiltSection((await params).section);
  const session = await requireAdminPage(section?.path ?? ADMIN_ROOT_PATH);
  if (session.status !== "admin") return null;
  if (section === undefined) notFound();
  return <NotAvailable section={section.id} />;
}
