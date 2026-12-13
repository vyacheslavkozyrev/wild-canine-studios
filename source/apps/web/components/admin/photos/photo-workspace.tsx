"use client";

import { useCallback, useState } from "react";
import { removeSessionPhoto } from "../../../lib/photo-requests";
import { PhotoList } from "./photo-list";
import type { PhotoListData } from "./use-photo-refresh";
import { UploadArea } from "./upload-area";

/** The rows of one page of the list. */
const PAGE_SIZE = 20;

// The workspace of the Photos page: the upload area, and under it the list of
// the server's photos, read again when a file finishes uploading or a photo is
// removed. `removePhoto` is what T018's confirmation dialog will call.
export function PhotoWorkspace({
  bookingId,
  initial,
}: {
  bookingId: string;
  initial: PhotoListData;
}) {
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
    <>
      <UploadArea bookingId={bookingId} onUploaded={refresh} />
      <PhotoList
        bookingId={bookingId}
        initial={initial}
        pageSize={PAGE_SIZE}
        refreshKey={refreshKey}
        onRemove={removePhoto}
      />
    </>
  );
}
