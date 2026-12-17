import { useTranslations } from "next-intl";
import styles from "./gallery.module.css";

export type GalleryNoticeKind = "unknown_link" | "unavailable";

// A state of the client's gallery page without a form (F-18 screens 11 and 12): a card with
// the heading, the explanation and the studio email. An unknown link says nothing of any
// booking (AC-012). `email` is the studio email from the studio settings; without it the
// button is left out.
export function GalleryNotice({
  kind,
  email,
}: {
  kind: GalleryNoticeKind;
  email?: string;
}) {
  const t = useTranslations("Gallery.notices");
  const lines = ["text1", "text2", "text3"].filter((line) =>
    t.has(`${kind}.${line}`),
  );
  return (
    <section className={styles.page}>
      <div className={styles.noticeCard}>
        <h1 className={styles.title}>{t(`${kind}.title`)}</h1>
        {lines.map((line) => (
          <p key={line} className={styles.noticeText}>
            {t(`${kind}.${line}`)}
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
