"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { PublishReviewDialog } from "./publish-dialog";
import { RemoveReviewDialog } from "./remove-dialog";
import styles from "./reviews.module.css";

// The buttons of one review (F-22 AC-023, AC-025, AC-030). Publish exists only
// for a waiting review; Remove for a waiting or published one. They are at
// least 44 px high on a phone (48 px, screen 14). Each opens its confirmation
// (screens 12, 13); once the change is saved the list is read again.
export function ReviewActions({
  id,
  name,
  summary,
  canPublish,
}: {
  id: string;
  name: string;
  summary: string;
  canPublish: boolean;
}) {
  const t = useTranslations("Admin.Reviews");
  const router = useRouter();
  const [open, setOpen] = useState<"publish" | "remove" | null>(null);
  const done = () => {
    setOpen(null);
    router.refresh();
  };
  return (
    <div className={styles.actions} data-review={id}>
      {canPublish && (
        <button
          type="button"
          className={`${styles.button} ${styles.publish}`}
          aria-label={t("publishLabel", { name })}
          onClick={() => setOpen("publish")}
        >
          {t("publish")}
        </button>
      )}
      <button
        type="button"
        className={`${styles.button} ${styles.remove}`}
        aria-label={t("removeLabel", { name })}
        onClick={() => setOpen("remove")}
      >
        {t("remove")}
      </button>
      {open === "publish" && (
        <PublishReviewDialog
          id={id}
          summary={summary}
          onCancel={() => setOpen(null)}
          onDone={done}
        />
      )}
      {open === "remove" && (
        <RemoveReviewDialog
          id={id}
          summary={summary}
          onCancel={() => setOpen(null)}
          onDone={done}
        />
      )}
    </div>
  );
}
