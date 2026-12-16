"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRef, useState, type CSSProperties } from "react";
import { PhotoDownload, type DownloadHandlers } from "./photo-download-button";
import { PhotoSelect } from "./photo-select";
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
  chosen,
  failed,
  onToggle,
  includedCount,
  extraPhotoCents,
  mode,
  download,
}: {
  token: string;
  photos: readonly GridPhoto[];
  total: number;
  /** Every chosen photo of the gallery, loaded or not; the state is held by the parent. */
  chosen: ReadonlySet<string>;
  /** The last save failed (the tick went back). */
  failed: boolean;
  onToggle: (photoId: string) => void;
  includedCount: number;
  extraPhotoCents: number;
  /** `final`: paid, no controls, the chosen photos marked; `locked`: controls drawn, disabled. */
  mode: "edit" | "locked" | "final" | "delivered";
  /** `delivered` only: `chosen` holds the delivered photos; they get a Download button. */
  download?: DownloadHandlers;
}) {
  const t = useTranslations("Gallery.view");
  const locale = useLocale();
  const [open, setOpen] = useState<number | undefined>(undefined);
  const opener = useRef<HTMLButtonElement | null>(null);
  const delivered = mode === "delivered";
  const final = mode === "final" || delivered;
  const count = chosen.size;
  const extra = Math.max(0, count - includedCount);
  const price = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: extraPhotoCents % 100 === 0 ? 0 : 2,
  }).format(extraPhotoCents / 100);

  return (
    <>
      {!delivered && (
        <>
          <p className={styles.galleryCount}>
            {t("counter", { count, included: includedCount })}
            {extra > 0 && ` · ${t("extra", { count: extra })}`}
            {` · ${t("watermark")}`}
          </p>
          <p className={styles.selectNote}>
            {t("extraPrice", { included: includedCount, price })}
          </p>
        </>
      )}
      {!delivered && total < includedCount && (
        <p className={styles.selectNote}>
          {t("fewer", { total, included: includedCount })}
        </p>
      )}
      {failed && (
        <p
          className={`${styles.banner} ${styles.orderBanner} ${styles.errorBanner}`}
          role="alert"
        >
          {t("saveFailed")}
        </p>
      )}
      <ul className={styles.grid} aria-label={t("gridLabel")}>
        {photos.map((photo, index) => (
          <li
            key={photo.id}
            className={`${styles.gridItem} ${chosen.has(photo.id) && !final ? styles.gridItemSelected : ""} ${delivered && !chosen.has(photo.id) ? styles.gridItemFaded : ""}`}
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
                alt={t(
                  chosen.has(photo.id) && !final
                    ? "photoAltSelected"
                    : "photoAlt",
                  {
                    number: index + 1,
                    total,
                  },
                )}
                width={photo.width}
                height={photo.height}
                loading="lazy"
                decoding="async"
              />
            </button>
            {delivered ? (
              chosen.has(photo.id) && download !== undefined ? (
                <PhotoDownload
                  photoId={photo.id}
                  number={index + 1}
                  total={total}
                  {...download}
                />
              ) : (
                <span className={styles.notIncluded}>{t("notIncluded")}</span>
              )
            ) : final ? (
              chosen.has(photo.id) && (
                <span className={styles.chosenTag}>{t("chosenTag")}</span>
              )
            ) : (
              <PhotoSelect
                number={index + 1}
                total={total}
                selected={chosen.has(photo.id)}
                disabled={mode === "locked"}
                onToggle={() => onToggle(photo.id)}
              />
            )}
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
