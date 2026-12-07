"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAdminSave } from "../form/use-admin-save";
import { ConfirmDialog } from "../content/confirm-dialog";
import formStyles from "../form/form.module.css";
import { DELETED_PATH } from "./portfolio-paths";

// "Delete photo" (F-10 AC-029, AC-030; screen 17): asks first, with focus on
// "Keep"; "Delete" calls the route and opens the list, which says so. A
// failure is shown in the dialog and nothing changes. The navigation is not a
// link, so the leave prompt of unsaved edits does not stand in its way.

export function DeletePhoto({ url }: { readonly url: string }) {
  const t = useTranslations("Admin.Portfolio.delete");
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const deleting = useAdminSave<unknown>({
    url,
    method: "DELETE",
    fields: [],
    onSaved: () => router.push(DELETED_PATH),
  });
  // Any answer but success is "Couldn't delete", whatever the refusal.
  const failed = deleting.state === "failed" || deleting.state === "refused";

  return (
    <>
      <button
        type="button"
        className={formStyles.danger}
        onClick={() => setAsking(true)}
      >
        {t("button")}
      </button>
      {asking ? (
        <ConfirmDialog
          title={t("title")}
          text={t("text")}
          cancelLabel={t("keep")}
          confirmLabel={t("confirm")}
          tone="danger"
          error={failed ? t("failed") : null}
          onCancel={() => setAsking(false)}
          onConfirm={() => {
            if (!deleting.saving) void deleting.save(undefined);
          }}
        />
      ) : null}
    </>
  );
}
