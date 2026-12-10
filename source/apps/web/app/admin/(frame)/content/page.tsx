import {
  EMAIL_MESSAGES,
  isUnderLegalReview,
  STUDIO_TIME_ZONE,
} from "@wcs/core";
import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminPage } from "../../../../auth/guard";
import styles from "../../../../components/admin/content/content.module.css";
import { adminTranslator } from "../../../../i18n/admin";
import {
  storedPageTexts,
  storedPolicies,
  storedStudioSettings,
} from "../../../../site/content";

const t = adminTranslator();
// "Dec 5, 2026" in the studio's time zone (screen 07).
const day = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: STUDIO_TIME_ZONE,
});

export const metadata: Metadata = {
  title: t("Metadata.title", { page: t("Sections.content") }),
};

/** The three parts, each at `/admin/content/<id>`. */
const parts = ["studio", "pages", "policies", "emails"] as const;

// The Content section at `/admin/content` (F-08 AC-025, screen 07; F-09
// AC-026, screen 01): its four parts, each a whole-row link with its note at
// the right, read fresh.
export default async function ContentPage() {
  const session = await requireAdminPage("/admin/content");
  if (session.status !== "admin") return null;
  const [settings, pages, policies] = await Promise.all([
    storedStudioSettings(),
    storedPageTexts(),
    storedPolicies(),
  ]);
  const notes = {
    studio: t("Content.studio.note", {
      date: day.format(new Date(settings.updatedAt)),
    }),
    pages: t("Content.pages.note", { count: pages.length }),
    emails: t("Content.emails.note", { count: EMAIL_MESSAGES.length }),
    policies: t("Content.policies.note", {
      count: policies.filter(
        ({ published }) =>
          published !== undefined && isUnderLegalReview(published),
      ).length,
    }),
  };
  return (
    <>
      <h1 className={styles.title}>{t("Sections.content")}</h1>
      <p className={styles.intro}>{t("Content.intro")}</p>
      <ul className={styles.parts}>
        {parts.map((part) => (
          <li key={part}>
            <Link className={styles.part} href={`/admin/content/${part}`}>
              <h2 className={styles.partTitle}>{t(`Content.${part}.title`)}</h2>
              <span className={styles.description}>
                {part === "emails"
                  ? t("Content.emails.description", {
                      count: EMAIL_MESSAGES.length,
                    })
                  : t(`Content.${part}.description`)}
              </span>
              <span className={styles.note}>{notes[part]}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
