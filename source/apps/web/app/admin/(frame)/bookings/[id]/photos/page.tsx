import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdminPage } from "../../../../../../auth/guard";
import { DeliveryPanel } from "../../../../../../components/admin/bookings/delivery-panel";
import { LifecyclePanel } from "../../../../../../components/admin/bookings/lifecycle-panel";
import { MessageBand } from "../../../../../../components/admin/form/message-band";
import { ReviewInvitationPanel } from "../../../../../../components/admin/photos/review-invitation-panel";
import { PhotoWorkspace } from "../../../../../../components/admin/photos/photo-workspace";
import { PhotosPage } from "../../../../../../components/admin/photos/photos-page";
import styles from "../../../../../../components/admin/photos/photos.module.css";
import { adminTranslator } from "../../../../../../i18n/admin";
import {
  PHOTO_PAGE_SIZE,
  storedDelivery,
  storedInvitation,
  storedLifecycle,
  storedSessionPhotos,
} from "../../../../../../site/admin-photos";

interface PhotosProps {
  params: Promise<{ id: string }>;
}

const t = adminTranslator();

// The title is the section's, never the client's name (F-15 AC-034).
export const metadata: Metadata = {
  title: t("Metadata.title", { page: t("Sections.sessions") }),
};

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
    PHOTO_PAGE_SIZE,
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
  const lifecycle = await storedLifecycle(id);
  // Deleted photos: no delivery action and no photo list (F-21 AC-048).
  const deleted = lifecycle?.status === "photos_deleted";
  const delivery = deleted ? null : await storedDelivery(id);
  const invitation = delivery === null ? null : await storedInvitation(id);
  return (
    <PhotosPage
      result={result}
      bookingId={id}
      previewsConfigured={previewsConfigured}
      lifecycle={
        lifecycle === null ? null : <LifecyclePanel lifecycle={lifecycle} />
      }
      invitation={
        invitation === null ? null : (
          <ReviewInvitationPanel
            bookingId={id}
            invitation={invitation}
            closesAt={lifecycle?.closesAt}
          />
        )
      }
      delivery={
        delivery === null ? null : (
          <DeliveryPanel bookingId={id} delivery={delivery} />
        )
      }
    >
      {result.kind === "photos" && !deleted ? (
        <PhotoWorkspace
          bookingId={id}
          initial={result.value}
          readOnly={result.value.readOnly === true}
          clientName={result.value.booking.clientName}
          publishFacts={result.value.publishFacts}
          gallery={result.value.gallery}
        />
      ) : null}
    </PhotosPage>
  );
}
