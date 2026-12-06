import Image from "next/image";
import { adminTranslator } from "../../../i18n/admin";
import { GoogleButton } from "./google-button";
import type { SignInNotice } from "./sign-in-notice";
import styles from "./sign-in.module.css";

// The sign-in page's card (F-08 screens 01, 02): the mark, the studio's name,
// the heading, the message band, and the one Google button; no email or
// password field (AC-001) and never an address (AC-003).
export function SignInCard({
  notice,
  returnTo,
}: {
  notice: SignInNotice | null;
  returnTo: string;
}) {
  const t = adminTranslator();
  return (
    <main className={styles.page}>
      <section className={styles.card} aria-labelledby="admin-sign-in-title">
        <Image
          className={styles.mark}
          src="/brand/mark.svg"
          alt=""
          width={64}
          height={64}
        />
        <p className={styles.studio}>{t("Brand.name")}</p>
        <h1 id="admin-sign-in-title" className={styles.title}>
          {t("SignIn.title")}
        </h1>
        {notice === null ? null : (
          <p
            className={notice === "signedOut" ? styles.info : styles.error}
            role={notice === "signedOut" ? "status" : "alert"}
          >
            <span className={styles.icon} aria-hidden="true" />
            {t(`SignIn.${notice}`)}
          </p>
        )}
        <p className={styles.intro}>{t("SignIn.intro")}</p>
        <GoogleButton returnTo={returnTo} />
      </section>
    </main>
  );
}
