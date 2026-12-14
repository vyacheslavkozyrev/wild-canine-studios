import { useLocale, useTranslations } from "next-intl";
import styles from "./gallery.module.css";

export type GalleryNoticeKind = "unknown_link" | "closed" | "unavailable";

// The studio's own time zone: the close date is the day in Buffalo Grove (as the email's).
const STUDIO_ZONE = "America/Chicago";

// A state of the client's gallery page without a form (F-18 screens 11 and 12): a card with
// the heading, the explanation and the studio email. An unknown link says nothing of any
// booking (AC-012); a closed gallery says only when it closed (AC-016). `email` is the
// studio email from the studio settings; without it the button is left out.
export function GalleryNotice({
  kind,
  closesAt,
  email,
}: {
  kind: GalleryNoticeKind;
  closesAt?: string;
  email?: string;
}) {
  const t = useTranslations("Gallery.notices");
  const locale = useLocale();
  const date =
    closesAt === undefined
      ? ""
      : new Intl.DateTimeFormat(locale, {
          dateStyle: "medium",
          timeZone: STUDIO_ZONE,
        }).format(new Date(closesAt));
  const lines = ["text1", "text2", "text3"].filter((line) =>
    t.has(`${kind}.${line}`),
  );
  return (
    <section className={styles.page}>
      <div className={styles.noticeCard}>
        <h1 className={styles.title}>{t(`${kind}.title`)}</h1>
        {lines.map((line) => (
          <p key={line} className={styles.noticeText}>
            {t(`${kind}.${line}`, { date })}
          </p>
        ))}
        {email !== undefined && (
          <a className={styles.emailButton} href={`mailto:${email}`}>
            {email}
          </a>
        )}
      </div>
    </section>
  );
}
