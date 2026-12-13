"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { readPhotoPage } from "../../../lib/photo-requests";

// The list of the Photos page, kept fresh (F-17 AC-030, AC-035, AC-039): one
// page read from the admin route, read again every few seconds while a photo
// is uploading or processing, and when `refreshKey` changes (a file finished
// uploading, a photo was removed). The rows are replaced in place, so the
// scroll and an open dialog stay.

export const REFRESH_MS = 4000;

export type PhotoListState = "uploading" | "processing" | "ready" | "failed";

export interface PhotoListRow {
  readonly id: string;
  readonly fileName: string;
  readonly sizeBytes: number;
  readonly state: PhotoListState;
  readonly reason?: string;
  readonly canRetry: boolean;
}

export interface PhotoListData {
  readonly counts: Readonly<Record<PhotoListState | "total", number>>;
  readonly rows: readonly PhotoListRow[];
}

export function isWorking(counts: PhotoListData["counts"]): boolean {
  return counts.uploading + counts.processing > 0;
}

export function usePhotoRefresh({
  bookingId,
  initial,
  pageSize,
  refreshKey,
}: {
  bookingId: string;
  initial: PhotoListData;
  pageSize: number;
  refreshKey: number;
}) {
  const [data, setData] = useState(initial);
  const [page, setPage] = useState(1);
  const [failed, setFailed] = useState(false);
  const pageRef = useRef(page);
  useEffect(() => {
    pageRef.current = page;
  }, [page]);

  const inFlight = useRef(false);

  const reload = useCallback(
    async (wanted: number) => {
      inFlight.current = true;
      const next = await readPhotoPage<PhotoListData>(bookingId, wanted);
      inFlight.current = false;
      if (pageRef.current !== wanted) return;
      setFailed(next === undefined);
      if (next === undefined) return;
      const pages = Math.max(1, Math.ceil(next.counts.total / pageSize));
      if (wanted > pages) setPage(pages);
      else setData(next);
    },
    [bookingId, pageSize],
  );

  const first = useRef(true);
  useEffect(() => {
    if (first.current && page === 1 && refreshKey === 0) {
      first.current = false;
      return;
    }
    first.current = false;
    void reload(page);
  }, [page, refreshKey, reload]);

  const working = isWorking(data.counts);
  useEffect(() => {
    if (!working) return undefined;
    const timer = setInterval(() => {
      // A read still waiting (it times out by itself) is not stacked on.
      if (!inFlight.current) void reload(pageRef.current);
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [working, reload]);

  return {
    data,
    page,
    setPage,
    failed,
    reloadNow: () => reload(pageRef.current),
  };
}
