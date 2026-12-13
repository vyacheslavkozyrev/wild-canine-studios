import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdminPage } from "../../../../../../auth/guard";
import { MessageBand } from "../../../../../../components/admin/form/message-band";
import { UploadArea } from "../../../../../../components/admin/photos/upload-area";
import { PhotosPage } from "../../../../../../components/admin/photos/photos-page";
import styles from "../../../../../../components/admin/photos/photos.module.css";
import { adminTranslator } from "../../../../../../i18n/admin";
import { storedSessionPhotos } from "../../../../../../site/admin-photos";

interface PhotosProps {
  params: Promise<{ id: string }>;
}

const t = adminTranslator();

// The title is the section's, never the client's name (F-15 AC-034).
export const metadata: Metadata = {
  title: t("Metadata.title", { page: t("Sections.sessions") }),
};

/** The rows of one page; paging comes with the list (T017). */
const PAGE_SIZE = 20;

// The Photos page of a session at `/admin/bookings/<id>/photos` (F-17 AC-001
// to AC-004, AC-047), read fresh; an unknown id answers 404 after the guard.
export default async function SessionPhotosPage({ params }: PhotosProps) {
  const { id } = await params;
  const session = await requireAdminPage(
    `/admin/bookings/${encodeURIComponent(id)}/photos`,
  );
  if (session.status !== "admin") return null;
  const { result, previewsConfigured } = await storedSessionPhotos(
    id,
    PAGE_SIZE,
  );
  if (result.kind === "not_found") notFound();
  if (result.kind === "error") {
    return (
      <>
        <h1 className={styles.title}>{t("Sections.sessions")}</h1>
        <div className={styles.workspace}>
          <MessageBand tone="error">{t("Photos.readFailed")}</MessageBand>
        </div>
      </>
    );
  }
  return (
    <PhotosPage
      result={result}
      bookingId={id}
      previewsConfigured={previewsConfigured}
    >
      <UploadArea bookingId={id} />
    </PhotosPage>
  );
}
