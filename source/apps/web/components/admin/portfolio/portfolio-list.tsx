import type { PortfolioPhotoFilter } from "@wcs/core";
import type { AdminPortfolioPhoto } from "@wcs/server";
import Image from "next/image";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { adminPhotoImageUrl, photoImageSize } from "../../../site/photo-image";
import styles from "./portfolio.module.css";

// The photos, published or not, in order (F-10 AC-018, screens 07 and 18): a
// table from 1024 px, each row a card below; the description opens the
// photo's page; the Move buttons move it one place (AC-019). Rendered by
// `PortfolioOrder`, which holds the order.

export type MoveDirection = "up" | "down";

/** The id of a photo's Move button, for the focus after a move. */
export const moveButtonId = (id: string, direction: MoveDirection) =>
  `move-${id}-${direction}`;

export function PortfolioList({
  photos,
  labelledBy,
  filterNames,
  saving,
  onMove,
}: {
  photos: readonly AdminPortfolioPhoto[];
  /** The id of the heading that names the list. */
  labelledBy: string;
  /** The English name of each filter by its key (F-31 AC-013); a key the list
   * lacks is shown as it is. */
  filterNames: Readonly<Record<string, string>>;
  /** While the order is saving, every Move button is inactive. */
  saving: boolean;
  onMove: (index: number, direction: MoveDirection) => void;
}) {
  const t = useTranslations("Admin.Portfolio");
  const moveButton = (
    { photo }: AdminPortfolioPhoto,
    index: number,
    direction: MoveDirection,
  ) => (
    <button
      type="button"
      id={moveButtonId(photo.id, direction)}
      className={`${styles.move} ${direction === "up" ? styles.moveUp : styles.moveDown}`}
      aria-label={t(`move.${direction}Label`, { name: photo.description.en })}
      aria-disabled={saving ? "true" : undefined}
      onClick={() => {
        if (!saving) onMove(index, direction);
      }}
    >
      {t(`move.${direction}`)}
    </button>
  );
  return (
    <table className={styles.table} aria-labelledby={labelledBy}>
      <thead>
        <tr>
          <th scope="col">{t("columns.photo")}</th>
          <th scope="col">{t("columns.description")}</th>
          <th scope="col">{t("columns.filters")}</th>
          <th scope="col">{t("columns.status")}</th>
          <th scope="col">{t("columns.source")}</th>
          <th scope="col">{t("columns.order")}</th>
        </tr>
      </thead>
      <tbody>
        {photos.map((entry, index) => {
          const { photo, source } = entry;
          const { width, height } = photoImageSize(photo, "thumb");
          const caption = photo.caption.en.trim();
          return (
            <tr key={photo.id} className={styles.row}>
              <td className={styles.thumb}>
                <Image
                  src={adminPhotoImageUrl(photo, "thumb")}
                  width={width}
                  height={height}
                  alt={photo.description.en}
                  className={styles.image}
                />
              </td>
              <th scope="row" className={styles.description}>
                <Link href={`/admin/portfolio/${photo.id}`}>
                  {photo.description.en}
                </Link>
                {caption === "" ? null : (
                  <span className={styles.caption}>
                    {t("caption", { caption })}
                  </span>
                )}
              </th>
              <td className={styles.filters}>
                {photo.filters
                  .map(
                    (filter: PortfolioPhotoFilter) =>
                      filterNames[filter] ?? filter,
                  )
                  .join(", ")}
              </td>
              <td className={styles.status}>
                <span
                  className={`${styles.tag} ${photo.published ? styles.published : styles.unpublished}`}
                >
                  {photo.published
                    ? t("status.published")
                    : t("status.unpublished")}
                </span>
                {photo.bestPhoto ? (
                  <span className={`${styles.tag} ${styles.best}`}>
                    {t("bestPhoto")}
                  </span>
                ) : null}
              </td>
              <td className={styles.source}>
                {source.kind === "direct" ? (
                  t("source.direct")
                ) : (
                  <>
                    <span>{t("source.session")}</span>
                    <span className={styles.release}>
                      {source.release === null
                        ? t("source.releaseNotFound")
                        : t("source.release", {
                            choice: t(`releaseChoice.${source.release.choice}`),
                          })}
                    </span>
                  </>
                )}
              </td>
              <td className={styles.order}>
                {index > 0 ? moveButton(entry, index, "up") : null}
                {index < photos.length - 1
                  ? moveButton(entry, index, "down")
                  : null}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
