"use client";

import { useRouter } from "next/navigation";
import { canPublishGallery } from "@wcs/core";
import { useCallback, useEffect, useState } from "react";
import { removeSessionPhoto } from "../../../lib/photo-requests";
import type { PublishedResult } from "../../../lib/gallery-requests";
import { GalleryPanel, type GalleryView } from "./gallery-panel";
import { PhotoList } from "./photo-list";
import type { PhotoListData } from "./use-photo-refresh";
import { PublishedResultProvider } from "./published-result";
import { PublishPanel } from "./publish-panel";
import type { PublishFactsData } from "./publish-dialog";
import { UploadArea } from "./upload-area";

/** The rows of one page of the list. */
const PAGE_SIZE = 20;

// The workspace of the Photos page: the upload area, and under it the list of
// the server's photos, read again when a file finishes uploading or a photo is
// removed. A published gallery gets the list alone, read-only (AC-041).
export function PhotoWorkspace({
  bookingId,
  initial,
  readOnly = false,
  clientName,
  publishFacts,
  gallery,
}: {
  bookingId: string;
  initial: PhotoListData;
  readOnly?: boolean;
  clientName: string;
  publishFacts?: PublishFactsData | undefined;
  gallery?: GalleryView | undefined;
}) {
  const router = useRouter();
  const [counts, setCounts] = useState(initial.counts);
  // The one-time password, kept for the published panel (F-18 AC-007).
  const [published, setPublished] = useState<PublishedResult>();
  const onPublished = useCallback(
    (result: PublishedResult) => {
      setPublished(result);
      router.refresh();
    },
    [router],
  );
  // The facts of the confirmation are read with the page, and only while
  // publishing is allowed. When the live counts turn publishable (a failed
  // photo was removed, the last one became ready) on a page read while it was
  // blocked, read the page again so the facts arrive.
  const publishable = canPublishGallery("in_editing", counts).ok;
  const hasFacts = publishFacts !== undefined;
  useEffect(() => {
    if (!readOnly && publishable && !hasFacts) router.refresh();
  }, [readOnly, publishable, hasFacts, router]);
  const [refreshKey, setRefreshKey] = useState(0);
  const refresh = useCallback(() => setRefreshKey((key) => key + 1), []);
  const removePhoto = useCallback(
    async (photoId: string): Promise<boolean> => {
      const removed = await removeSessionPhoto(bookingId, photoId);
      if (removed) refresh();
      return removed;
    },
    [bookingId, refresh],
  );
  return (
    <PublishedResultProvider value={published}>
      {gallery === undefined ? null : (
        <GalleryPanel
          bookingId={bookingId}
          clientName={clientName}
          gallery={gallery}
          photoCount={initial.counts.total}
        />
      )}
      {readOnly ? null : (
        <PublishPanel
          bookingId={bookingId}
          clientName={clientName}
          counts={counts}
          facts={publishFacts}
          onPublished={onPublished}
        />
      )}
      {readOnly ? null : (
        <UploadArea bookingId={bookingId} onUploaded={refresh} />
      )}
      <PhotoList
        bookingId={bookingId}
        initial={initial}
        pageSize={PAGE_SIZE}
        refreshKey={refreshKey}
        onRemove={readOnly ? undefined : removePhoto}
        onCounts={setCounts}
      />
    </PublishedResultProvider>
  );
}
