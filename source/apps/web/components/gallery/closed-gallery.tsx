import type { RestoringOffer } from "@wcs/server";
import { useLocale, useTranslations } from "next-intl";
import { Prose } from "../prose/prose";
import { closeDate } from "./gallery-view";
import { feeText } from "./gallery-text";
import styles from "./gallery.module.css";
import { RestoreButton } from "./restore-button";

// The closed gallery's page (F-21 screens 01, 02, 03, 05 and 13; AC-008 to AC-011): no
// photo, no preview address and no download, whatever the cookie. While the photos are
// stored: the fee, the days, "not guaranteed", the storage end and the back-up advice from
// the `gallery` page text, then the Restore button. After the deletion: no fee, no button,
// only the studio contact (AC-010). `text` is `undefined` only when the database lacks the
// closed section; the page then does not render this component.
export function ClosedGallery({
  token,
  closesAt,
  restoring,
  text,
  email,
}: {
  token: string;
  closesAt: string;
  restoring: RestoringOffer;
  text?: { offer: string; advice: string };
  email?: string;
}) {
  const t = useTranslations("Gallery.closed");
  const locale = useLocale();
  const contact = email !== undefined && (
    <a className={styles.emailButton} href={`mailto:${email}`}>
      {t("write")}
    </a>
  );
  return (
    <section className={styles.page}>
      <p
        className={`${styles.banner} ${styles.orderBanner} ${styles.lockedBanner} ${styles.closedOn}`}
        role="status"
      >
        {t("closedOn", { date: closeDate(closesAt, locale) })}
      </p>
      <div className={styles.closedCard}>
        {restoring.photosStored ? (
          <>
            <h1 className={styles.closedTitle}>{t("title")}</h1>
            {text !== undefined && (
              <>
                <Prose markdown={text.offer} file={`${locale}/gallery.md`} />
                {text.advice !== "" && (
                  <Prose markdown={text.advice} file={`${locale}/gallery.md`} />
                )}
              </>
            )}
            <RestoreButton
              token={token}
              fee={feeText(restoring.feeCents)}
              canPay={restoring.canPay}
              {...(email === undefined ? {} : { email })}
            />
          </>
        ) : (
          <>
            <h1 className={styles.closedTitle}>{t("deleted.title")}</h1>
            <p className={styles.noticeText}>{t("deleted.text1")}</p>
            <p className={styles.noticeText}>{t("deleted.text2")}</p>
            {contact}
          </>
        )}
      </div>
    </section>
  );
}
