import Image from "next/image";
import Link from "next/link";
import { adminTranslator } from "../../i18n/admin";
import styles from "./not-configured.module.css";

// The admin error page while a sign-in variable is missing (F-08 AC-005,
// screen 21): no sign-in button, and the missing variable only in the log,
// never on the page; "View site" leads to the public site, which keeps working.
export function NotConfigured() {
  const t = adminTranslator();
  return (
    <main className={styles.page}>
      <section className={styles.card} aria-labelledby="admin-not-configured">
        <Image
          className={styles.mark}
          src="/brand/mark.svg"
          alt=""
          width={64}
          height={64}
        />
        <h1 id="admin-not-configured" className={styles.title}>
          {t("NotConfigured.title")}
        </h1>
        <p className={styles.text}>
          {t("NotConfigured.text")}
          <br />
          {t("NotConfigured.publicSite")}
        </p>
        {/* The public site has its own root layout: Next.js loads it in full. */}
        <Link className={styles.link} href="/">
          {t("NotConfigured.viewSite")}
        </Link>
      </section>
    </main>
  );
}
