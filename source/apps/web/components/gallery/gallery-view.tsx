import type { GalleryPageView } from "@wcs/server";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { Link as LocalizedLink } from "../../i18n/navigation";
import { Prose } from "../prose/prose";
import styles from "./gallery.module.css";
import { GallerySelection } from "./gallery-selection";
import { DeliveredGrid } from "./photo-download";
import type { PaymentReturn } from "./order-state";

// The studio's own time zone: the close date is the day in Buffalo Grove (as the email's).
const STUDIO_ZONE = "America/Chicago";

/** How many photos one "Show more photos" step adds (screens 13 and 14). */
export const GALLERY_PAGE_SIZE = 12;

/** The close date in the language of the page (F-18 AC-027). */
export function closeDate(closesAt: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone: STUDIO_ZONE,
  }).format(new Date(closesAt));
}

// The unlocked gallery (F-18 screens 13 and 14; AC-026 to AC-032): the facts card (service,
// how many photos to choose, the close date, the back-up advice from the page texts and the
// rules link), then the grid of previews, 12 at a time. "Show more photos" is a link to the
// same page with the next `page` number: the page reads the next slice on the server.
// Each preview has a select control that saves on each tick (F-19 screens 01, 13 and 14).
export function GalleryView({
  view,
  token,
  advice,
  pageNumber,
  payment,
}: {
  view: GalleryPageView;
  token: string;
  advice: string;
  pageNumber: number;
  /** `?payment=` of the return from Checkout (wording only; the order's state decides). */
  payment?: PaymentReturn | undefined;
}) {
  const t = useTranslations("Gallery.view");
  const locale = useLocale();
  const shown = view.photos.length;
  const delivered = view.delivery.delivered;
  // Only the id and the size cross to the client component: the read links of the server
  // view (`previewUrl`) must not reach the browser (previews load from the cookie-checked route).
  const gridPhotos = view.photos.map(({ id, width, height }) => ({
    id,
    ...(width === undefined ? {} : { width }),
    ...(height === undefined ? {} : { height }),
  }));
  const factsCard = (
    <div className={styles.facts}>
      {delivered ? (
        <p className={styles.factsHead}>{t("delivered.keepSafe")}</p>
      ) : (
        <>
          <p className={styles.factsHead}>
            {t("choose", { count: view.photoCount })}
          </p>
          <p className={styles.factsText}>{t("next")}</p>
        </>
      )}
      <p className={styles.factsText}>
        {delivered
          ? t("delivered.closesOn", {
              date: closeDate(view.closesAt, locale),
            })
          : t("opensOn", { date: closeDate(view.closesAt, locale) })}
      </p>
      {advice !== "" && (
        <Prose markdown={advice} file={`${locale}/gallery.md`} />
      )}
      <LocalizedLink href="/policies/gallery" className={styles.rulesLink}>
        {t("rules")}
      </LocalizedLink>
      {delivered && (
        <p className={styles.factsText}>{t("delivered.previews")}</p>
      )}
    </div>
  );
  const more = (
    <>
      <p className={styles.showing}>
        {t("showing", { shown, total: view.total })}
      </p>
      {shown < view.total && (
        <Link
          className={styles.moreButton}
          href={`?page=${pageNumber + 1}`}
          scroll={false}
        >
          {t("more")}
        </Link>
      )}
    </>
  );
  return (
    <section className={styles.galleryPage}>
      <h1 className={styles.galleryTitle}>
        {view.firstName === ""
          ? t("titleNoName")
          : t("title", { name: view.firstName })}
      </h1>
      <p className={styles.gallerySubtitle}>
        {view.petName === undefined
          ? view.serviceName
          : t("subtitle", { pet: view.petName, service: view.serviceName })}
      </p>
      {delivered && (
        <p
          className={`${styles.banner} ${styles.orderBanner} ${styles.paidBanner}`}
          role="status"
        >
          {t("delivered.banner")}
        </p>
      )}
      {delivered && view.total !== 0 ? null : factsCard}
      {view.total === 0 ? (
        <p className={styles.factsText}>{t("empty")}</p>
      ) : delivered ? (
        <DeliveredGrid
          token={token}
          photos={gridPhotos}
          total={view.total}
          deliveredIds={view.delivery.deliveredPhotoIds}
          deliveredCount={view.delivery.deliveredCount}
          zip={{
            state: view.delivery.zipState,
            sizeBytes: view.delivery.zipSizeBytes,
          }}
          facts={factsCard}
        >
          {more}
        </DeliveredGrid>
      ) : (
        <GallerySelection
          token={token}
          photos={gridPhotos}
          total={view.total}
          selection={view.selection}
          serviceName={view.serviceName}
          payment={payment}
        >
          {more}
        </GallerySelection>
      )}
    </section>
  );
}
