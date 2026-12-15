"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRef, useState, type CSSProperties } from "react";
import { PhotoSelect } from "./photo-select";
import styles from "./gallery.module.css";
import { previewPath, type GridPhoto } from "./preview-path";
import { PhotoViewer } from "./photo-viewer";

// A change goes through the site's HTTP route, as the client component may not call `server`.
const SELECTION_URL = (token: string) =>
  `/api/gallery/${encodeURIComponent(token)}/selection`;

// The grid of watermarked previews (F-18 screens 13 and 14; AC-029, AC-030, AC-031). Each
// photo is a button that opens the viewer. The photos sit in justified rows: a box has the preview's own proportions from its
// width and height, so nothing jumps while the images load; images load lazily. The text
// alternative is "Photo N of M", never the file name.
export function PhotoGrid({
  token,
  photos,
  total,
  chosenIds,
  includedCount,
  extraPhotoCents,
}: {
  token: string;
  photos: readonly GridPhoto[];
  total: number;
  /** Every chosen photo of the gallery, loaded or not (the server's saved selection). */
  chosenIds: readonly string[];
  includedCount: number;
  extraPhotoCents: number;
}) {
  const t = useTranslations("Gallery.view");
  const locale = useLocale();
  const [open, setOpen] = useState<number | undefined>(undefined);
  const opener = useRef<HTMLButtonElement | null>(null);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(
    () => new Set(chosenIds),
  );
  const [failed, setFailed] = useState(false);

  // Saved on each tick (AC-002): the count changes at once and goes back if the save fails.
  async function toggle(photoId: string) {
    const selected = !chosen.has(photoId);
    const apply = (value: boolean) =>
      setChosen((current) => {
        const next = new Set(current);
        if (value) next.add(photoId);
        else next.delete(photoId);
        return next;
      });
    apply(selected);
    setFailed(false);
    try {
      const response = await fetch(SELECTION_URL(token), {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ photoId, selected }),
      });
      if (!response.ok) throw new Error("not saved");
    } catch {
      apply(!selected);
      setFailed(true);
    }
  }

  const count = chosen.size;
  const extra = Math.max(0, count - includedCount);
  const price = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: extraPhotoCents % 100 === 0 ? 0 : 2,
  }).format(extraPhotoCents / 100);

  return (
    <>
      <p className={styles.galleryCount}>
        {t("counter", { count, included: includedCount })}
        {extra > 0 && ` · ${t("extra", { count: extra })}`}
        {` · ${t("watermark")}`}
      </p>
      <p className={styles.selectNote}>
        {t("extraPrice", { included: includedCount, price })}
      </p>
      {total < includedCount && (
        <p className={styles.selectNote}>
          {t("fewer", { total, included: includedCount })}
        </p>
      )}
      {failed && (
        <p className={styles.selectError} role="alert">
          {t("saveFailed")}
        </p>
      )}
      <ul className={styles.grid} aria-label={t("gridLabel")}>
        {photos.map((photo, index) => (
          <li
            key={photo.id}
            className={`${styles.gridItem} ${chosen.has(photo.id) ? styles.gridItemSelected : ""}`}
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
                alt={t(chosen.has(photo.id) ? "photoAltSelected" : "photoAlt", {
                  number: index + 1,
                  total,
                })}
                width={photo.width}
                height={photo.height}
                loading="lazy"
                decoding="async"
              />
            </button>
            <PhotoSelect
              number={index + 1}
              total={total}
              selected={chosen.has(photo.id)}
              onToggle={() => void toggle(photo.id)}
            />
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
