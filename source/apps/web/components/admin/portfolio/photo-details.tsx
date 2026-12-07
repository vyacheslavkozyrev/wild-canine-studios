import type { AdminPortfolioPhoto } from "@wcs/server";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { adminPhotoImageUrl } from "../../../site/photo-image";
import styles from "./portfolio.module.css";

// What the edit page shows above the form (F-10 AC-025, screens 15 and 16):
// the web-size preview (from the admin image route, the photo may be
// unpublished), where the photo came from, and the stored size.
export function PhotoDetails({ entry }: { entry: AdminPortfolioPhoto }) {
  const t = useTranslations("Admin.Portfolio");
  const { photo, source } = entry;
  return (
    <div className={styles.details}>
      <div>
        <h2 className={styles.detailLabel}>{t("details.photo")}</h2>
        <Image
          src={adminPhotoImageUrl(photo, "web")}
          width={photo.width}
          height={photo.height}
          alt={photo.description.en}
          className={styles.preview}
        />
      </div>
      <div>
        <h2 className={styles.detailLabel}>{t("details.source")}</h2>
        {source.kind === "direct" ? (
          <p className={styles.detailText}>{t("source.direct")}</p>
        ) : (
          <>
            <p className={styles.detailText}>{t("source.session")}</p>
            <p className={styles.detailNote}>
              {source.release === null
                ? t("source.releaseNotFound")
                : t("source.release", {
                    choice: t(`releaseChoice.${source.release.choice}`),
                  })}
            </p>
          </>
        )}
      </div>
      <div>
        <h2 className={styles.detailLabel}>{t("details.image")}</h2>
        <p className={styles.detailText}>
          {t("details.size", { width: photo.width, height: photo.height })}
        </p>
        <p className={styles.detailNote}>{t("details.replace")}</p>
      </div>
    </div>
  );
}
