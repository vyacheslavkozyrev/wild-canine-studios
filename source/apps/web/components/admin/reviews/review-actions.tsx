"use client";

import { useTranslations } from "next-intl";
import styles from "./reviews.module.css";

// The buttons of one review (F-22 AC-023, AC-025, AC-030). Publish exists only
// for a waiting review; Remove for a waiting or published one. They are at
// least 44 px high on a phone (48 px, screen 14). The confirmations and the
// calls to the routes are added by the next task (T021).
export function ReviewActions({
  id,
  name,
  canPublish,
}: {
  id: string;
  name: string;
  canPublish: boolean;
}) {
  const t = useTranslations("Admin.Reviews");
  return (
    <div className={styles.actions} data-review={id}>
      {canPublish && (
        <button
          type="button"
          className={`${styles.button} ${styles.publish}`}
          aria-label={t("publishLabel", { name })}
        >
          {t("publish")}
        </button>
      )}
      <button
        type="button"
        className={`${styles.button} ${styles.remove}`}
        aria-label={t("removeLabel", { name })}
      >
        {t("remove")}
      </button>
    </div>
  );
}
