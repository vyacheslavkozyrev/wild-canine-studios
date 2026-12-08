"use client";

import type { HolidayDateDocument } from "@wcs/core";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatAdminLongDate } from "../../../site/format";
import { ConfirmDialog } from "../content/confirm-dialog";
import formStyles from "../form/form.module.css";
import { useAdminSave } from "../form/use-admin-save";
import { DELETED_PATH } from "./holiday-paths";
import styles from "./holidays.module.css";

// "Delete this date" (F-12 AC-018; screens 06 to 08): asks first, with focus
// on "Cancel" and back on the button after it; "Delete" calls the route and
// opens the list, which says so. A date with a held or booked slot has no
// button, only the note.

export function DeleteDate({
  date,
  locked,
  url,
}: {
  readonly date: HolidayDateDocument;
  readonly locked: boolean;
  readonly url: string;
}) {
  const t = useTranslations("Admin.Holidays.delete");
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const deleting = useAdminSave<unknown>({
    url,
    method: "DELETE",
    fields: [],
    onSaved: () => router.push(DELETED_PATH),
  });
  const failed = deleting.state === "failed" || deleting.state === "refused";

  if (locked) return <p className={styles.deleteNote}>{t("locked")}</p>;
  return (
    <>
      <button
        type="button"
        className={`${formStyles.secondary} ${styles.deleteButton}`}
        onClick={() => setAsking(true)}
      >
        {t("button")}
      </button>
      {asking ? (
        <ConfirmDialog
          title={t("title")}
          text={t("text")}
          cancelLabel={t("cancel")}
          confirmLabel={t("confirm")}
          tone="danger"
          error={failed ? t("failed") : null}
          onCancel={() => setAsking(false)}
          onConfirm={() => {
            if (!deleting.saving) void deleting.save(undefined);
          }}
        >
          <p>
            {t("summary", {
              date: formatAdminLongDate(date.date),
              count: date.slots.filter((slot) => slot.status === "free").length,
            })}
          </p>
        </ConfirmDialog>
      ) : null}
    </>
  );
}
