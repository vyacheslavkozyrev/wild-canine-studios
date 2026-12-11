"use client";

import type { PartnerSharing, ReleaseChoice } from "@wcs/core";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { Link } from "../../i18n/navigation";
import styles from "./signing.module.css";

// The thanks page after signing (F-15 AC-023, screen 12): the adult's first name,
// the choice they made and that a copy is on its way.
export function SigningThanks({
  name,
  choice,
  partnerSharing,
  email,
}: {
  name: string;
  choice: ReleaseChoice;
  partnerSharing: PartnerSharing;
  email: string;
}) {
  const t = useTranslations("Signing");
  const tRelease = useTranslations("Booking.release");
  const heading = useRef<HTMLHeadingElement>(null);
  // The form is gone: put the reader at the confirmation.
  useEffect(() => heading.current?.focus(), []);
  return (
    <section className={styles.notice} aria-labelledby="thanks-title">
      <h1
        id="thanks-title"
        ref={heading}
        tabIndex={-1}
        className={styles.title}
      >
        {t("thanksTitle", { name: name.split(/\s+/)[0] ?? name })}
      </h1>
      <p role="status" className={styles.success}>
        <span aria-hidden="true">✓ </span>
        {t("thanksSigned")}
      </p>
      <h2 className={styles.subtitle}>{t("chosenTitle")}</h2>
      <p className={styles.chosen}>{tRelease(`choices.${choice}.title`)}</p>
      <p className={styles.text}>{tRelease(`choices.${choice}.description`)}</p>
      {partnerSharing.share ? (
        <p className={styles.text}>
          {t("partnerShared")} ({partnerSharing.partnerName})
        </p>
      ) : null}
      <p className={styles.text}>{t("changeNote", { email })}</p>
      <Link href="/" className={styles.home}>
        {t("home")}
      </Link>
    </section>
  );
}
