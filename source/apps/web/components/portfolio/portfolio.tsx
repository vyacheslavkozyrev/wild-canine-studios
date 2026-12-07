import {
  PORTFOLIO_FILTERS,
  type PortfolioFilterChoice,
  type PortfolioPhotoDocument,
  type PortfolioPhotoFilter,
} from "@wcs/core";
import Image from "next/image";
import { hasLocale, useLocale, useTranslations } from "next-intl";
import { Link } from "../../i18n/navigation";
import { routing } from "../../i18n/routing";
import { bookPage, pageById } from "../../site/pages";
import { photoImageSize, photoImageUrl } from "../../site/photo-image";
import { LargerView } from "./larger-view";
import styles from "./portfolio.module.css";

/** The filter's message key under `Portfolio`. */
const FILTER_KEYS: Record<PortfolioPhotoFilter, string> = {
  dogs: "filterDogs",
  "pets-with-people": "filterPetsWithPeople",
  holiday: "filterHoliday",
  "gotcha-day": "filterGotchaDay",
};

/** Photos of the first row (three on desktop) load at once, the rest lazily. */
const FIRST_ROW = 3;

// The public Portfolio page (F-10 AC-010 to AC-012, screens 01–04): the
// filter links, the grid of thumbnails linking to the web size, and the two
// messages that stand in for an empty grid. `photos` are all the published
// photos in order; the chosen filter narrows them here.
export function Portfolio({
  photos,
  filter,
}: {
  photos: readonly PortfolioPhotoDocument[];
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
      <nav className={styles.filters} aria-label={t("filtersLabel")}>
        <Link
          href={path}
          className={styles.filter}
          aria-current={filter === "all" ? "page" : undefined}
        >
          {t("filterAll")}
        </Link>
        {PORTFOLIO_FILTERS.map((name) => (
          <Link
            key={name}
            href={`${path}?filter=${name}`}
            className={styles.filter}
            aria-current={filter === name ? "page" : undefined}
          >
            {t(FILTER_KEYS[name])}
          </Link>
        ))}
      </nav>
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
