"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRef, useState, type CSSProperties } from "react";
import styles from "./gallery.module.css";
import { previewPath, type GridPhoto } from "./preview-path";
import { PhotoViewer } from "./photo-viewer";

// The grid of watermarked previews (F-18 screens 13 and 14; AC-029, AC-030, AC-031). Each
// photo is a button that opens the viewer. The photos sit in justified rows: a box has the preview's own proportions from its
// width and height, so nothing jumps while the images load; images load lazily. The text
// alternative is "Photo N of M", never the file name.
export function PhotoGrid({
  token,
  photos,
  total,
}: {
  token: string;
  photos: readonly GridPhoto[];
  total: number;
}) {
  const t = useTranslations("Gallery.view");
  const locale = useLocale();
  const [open, setOpen] = useState<number | undefined>(undefined);
  const opener = useRef<HTMLButtonElement | null>(null);

  return (
    <>
      <ul className={styles.grid} aria-label={t("gridLabel")}>
        {photos.map((photo, index) => (
          <li
            key={photo.id}
            className={styles.gridItem}
            style={
              photo.width !== undefined && photo.height !== undefined
                ? ({ "--ratio": photo.width / photo.height } as CSSProperties)
                : undefined
            }
          >
            <button
              type="button"
              className={styles.thumb}
              style={
                photo.width !== undefined && photo.height !== undefined
                  ? { aspectRatio: `${photo.width} / ${photo.height}` }
                  : undefined
              }
              onClick={(event) => {
                opener.current = event.currentTarget;
                setOpen(index);
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- the preview comes from the cookie-checked route and is already sized and watermarked */}
              <img
                className={styles.thumbImage}
                src={previewPath(locale, token, photo.id)}
                alt={t("photoAlt", { number: index + 1, total })}
                width={photo.width}
                height={photo.height}
                loading="lazy"
                decoding="async"
              />
            </button>
          </li>
        ))}
      </ul>
      {open !== undefined && (
        <PhotoViewer
          photos={photos}
          index={open}
          total={total}
          token={token}
          onIndex={setOpen}
          onClose={() => {
            setOpen(undefined);
            opener.current?.focus();
          }}
        />
      )}
    </>
  );
}
