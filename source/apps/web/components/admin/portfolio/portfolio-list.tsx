import type { PortfolioPhotoFilter } from "@wcs/core";
import type { AdminPortfolioPhoto } from "@wcs/server";
import Image from "next/image";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { adminPhotoImageUrl, photoImageSize } from "../../../site/photo-image";
import styles from "./portfolio.module.css";

// The photos, published or not, in order (F-10 AC-018, screens 07 and 18): a
// table from 1024 px, each row a card below; the description opens the
// photo's page. The Move buttons are added by `portfolio-order.tsx`.

export function PortfolioList({
  photos,
  labelledBy,
}: {
  photos: readonly AdminPortfolioPhoto[];
  /** The id of the heading that names the list. */
  labelledBy: string;
}) {
  const t = useTranslations("Admin.Portfolio");
  return (
    <table className={styles.table} aria-labelledby={labelledBy}>
      <thead>
        <tr>
          <th scope="col">{t("columns.photo")}</th>
          <th scope="col">{t("columns.description")}</th>
          <th scope="col">{t("columns.filters")}</th>
          <th scope="col">{t("columns.status")}</th>
          <th scope="col">{t("columns.source")}</th>
        </tr>
      </thead>
      <tbody>
        {photos.map(({ photo, source }) => {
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
                  .map((filter: PortfolioPhotoFilter) => t(`filters.${filter}`))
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
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
