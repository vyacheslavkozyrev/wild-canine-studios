import type {
  PortfolioFilterChoice,
  PortfolioFilterItem,
  PortfolioPhotoDocument,
} from "@wcs/core";
import Image from "next/image";
import { hasLocale, useLocale, useTranslations } from "next-intl";
import { Link } from "../../i18n/navigation";
import { routing } from "../../i18n/routing";
import { bookPage, pageById } from "../../site/pages";
import { photoImageSize, photoImageUrl } from "../../site/photo-image";
import { LargerView } from "./larger-view";
import styles from "./portfolio.module.css";

/** Photos of the first row (three on desktop) load at once, the rest lazily. */
const FIRST_ROW = 3;

// The public Portfolio page (F-10 AC-010 to AC-012, screens 01–04): the
// filter links, the grid of thumbnails linking to the web size, and the two
// messages that stand in for an empty grid. `photos` are all the published
// photos in order; the chosen filter narrows them here. `filters` is the
// stored list (F-31): its names in the page's language follow "All"; an empty
// list draws no row.
export function Portfolio({
  photos,
  filters,
  filter,
}: {
  photos: readonly PortfolioPhotoDocument[];
  filters: readonly PortfolioFilterItem[];
  filter: PortfolioFilterChoice;
}) {
  const t = useTranslations("Portfolio");
  const locale = useLocale();
  const language = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;
  const path = pageById("portfolio").path;
  const shown =
    filter === "all"
      ? photos
      : photos.filter((photo) => photo.filters.includes(filter));
  return (
    <div className={styles.page}>
      <p className={styles.eyebrow}>{t("eyebrow")}</p>
      <h1 className={styles.title}>{t("title")}</h1>
      <p className={styles.lead}>{t("lead")}</p>
      {filters.length > 0 && (
        <nav className={styles.filters} aria-label={t("filtersLabel")}>
          <Link
            href={path}
            className={styles.filter}
            aria-current={filter === "all" ? "page" : undefined}
          >
            {t("filterAll")}
          </Link>
          {filters.map((item) => (
            <Link
              key={item.key}
              href={`${path}?filter=${item.key}`}
              className={styles.filter}
              aria-current={filter === item.key ? "page" : undefined}
            >
              {item.name[language]}
            </Link>
          ))}
        </nav>
      )}
      {photos.length === 0 ? (
        <div className={styles.empty}>
          <p className={styles.message}>{t("comingSoon")}</p>
          <Link href={bookPage.path} className={styles.button}>
            {t("book")}
          </Link>
        </div>
      ) : shown.length === 0 ? (
        <div className={styles.empty}>
          <p className={styles.message}>{t("noMatch")}</p>
          <Link href={path} className={styles.link}>
            {t("seeAll")}
          </Link>
        </div>
      ) : (
        <LargerView
          photos={shown.map((photo) => ({
            id: photo.id,
            src: photoImageUrl(photo, "web"),
            ...photoImageSize(photo, "web"),
            alt: photo.description[language],
            caption: photo.caption[language],
          }))}
        >
          <ul className={styles.grid}>
            {shown.map((photo, index) => {
              const { width, height } = photoImageSize(photo, "thumb");
              return (
                <li key={photo.id}>
                  <a
                    href={photoImageUrl(photo, "web")}
                    data-photo-id={photo.id}
                    className={styles.photo}
                  >
                    <Image
                      src={photoImageUrl(photo, "thumb")}
                      width={width}
                      height={height}
                      alt={photo.description[language]}
                      loading={index < FIRST_ROW ? "eager" : "lazy"}
                      sizes="(min-width: 1024px) 361px, 50vw"
                      className={styles.image}
                    />
                  </a>
                </li>
              );
            })}
          </ul>
        </LargerView>
      )}
    </div>
  );
}
