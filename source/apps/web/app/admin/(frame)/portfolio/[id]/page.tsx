import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdminPage } from "../../../../../auth/guard";
import { MessageBand } from "../../../../../components/admin/form/message-band";
import { PhotoDetails } from "../../../../../components/admin/portfolio/photo-details";
import { PhotoForm } from "../../../../../components/admin/portfolio/photo-form";
import { ADDED_QUERY } from "../../../../../components/admin/portfolio/portfolio-paths";
import styles from "../../../../../components/admin/portfolio/portfolio.module.css";
import { adminTranslator } from "../../../../../i18n/admin";
import {
  ContentReadError,
  storedPortfolioFilters,
  storedPortfolioPhotos,
} from "../../../../../site/content";

const t = adminTranslator();

export const metadata: Metadata = {
  title: t("Metadata.title", { page: t("Portfolio.edit") }),
};

// A photo's page at `/admin/portfolio/<id>` (F-10 AC-025 to AC-028, AC-038;
// screens 15 and 16), read fresh; an unknown id answers 404. `?added=1` says
// the photo was just added (AC-022).
export default async function EditPhotoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const session = await requireAdminPage(
    `/admin/portfolio/${encodeURIComponent(id)}`,
  );
  if (session.status !== "admin") return null;
  const added = (await searchParams)[ADDED_QUERY] === "1";
  let photos;
  let filters;
  try {
    photos = await storedPortfolioPhotos();
    filters = await storedPortfolioFilters();
  } catch (error) {
    if (error instanceof ContentReadError) {
      return (
        <div className={styles.message}>
          <MessageBand tone="error">{t("Portfolio.unavailable")}</MessageBand>
        </div>
      );
    }
    throw error;
  }
  const entry = photos.find((candidate) => candidate.photo.id === id);
  if (entry === undefined) notFound();
  return (
    <PhotoForm
      key={entry.photo.id}
      photo={entry.photo}
      added={added}
      filters={filters.map(({ filter }) => filter)}
      details={<PhotoDetails entry={entry} />}
    />
  );
}
