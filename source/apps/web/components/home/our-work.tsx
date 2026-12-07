import type { PortfolioPhotoDocument } from "@wcs/core";
import Image from "next/image";
import { hasLocale, useLocale, useTranslations } from "next-intl";
import { Link } from "../../i18n/navigation";
import { routing } from "../../i18n/routing";
import { pageById } from "../../site/pages";
import { photoImageUrl } from "../../site/photo-image";
import styles from "./home.module.css";

/** The photos in pairs: a row of two on a phone; on desktop the pairs give
 * way and every photo shares one row (screens 01, 02). */
function pairsOf(
  photos: readonly PortfolioPhotoDocument[],
): (readonly PortfolioPhotoDocument[])[] {
  const pairs: (readonly PortfolioPhotoDocument[])[] = [];
  for (let start = 0; start < photos.length; start += 2) {
    pairs.push(photos.slice(start, start + 2));
  }
  return pairs;
}

// "Our work" (F-06 AC-007, screens 01–03): the best photos read from the
// database (F-07) in their order, each at its own proportions with its description in
// the page's language as `alt`; a labelled placeholder when there are none;
// the link to the portfolio page either way.
export function OurWork({
  photos,
}: {
  photos: readonly PortfolioPhotoDocument[];
}) {
  const t = useTranslations();
  const locale = useLocale();
  const language = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;
  return (
    <section
      className={`${styles.section} ${styles.listing}`}
      aria-labelledby="home-work"
    >
      <div className={styles.sectionHead}>
        <p className={styles.eyebrow}>{t("Home.workEyebrow")}</p>
        <h2 id="home-work" className={styles.heading}>
          {t("Home.workHeading")}
        </h2>
      </div>
      {photos.length === 0 ? (
        <p className={styles.placeholder}>
          <span className={styles.placeholderTag}>
            {t("Prose.placeholderTag")}
          </span>{" "}
          {t("Home.photosSoon")}
        </p>
      ) : (
        <div className={styles.photos}>
          {pairsOf(photos).map((pair) => (
            <div key={pair[0]?.id} className={styles.photoPair}>
              {pair.map((photo) => (
                <div
                  key={photo.id}
                  className={styles.photo}
                  // Each photo grows by its width-to-height ratio, so the
                  // photos of a row share one height at their own proportions:
                  // a computed value with no token (ui-styling rules).
                  style={{ flexGrow: photo.width / photo.height }}
                >
                  <Image
                    src={photoImageUrl(photo, "web")}
                    width={photo.width}
                    height={photo.height}
                    alt={photo.description[language]}
                  />
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
      <Link href={pageById("portfolio").path} className={styles.moreLink}>
        {t("Home.workLink")}
      </Link>
    </section>
  );
}
