"use client";

import { useTranslations } from "next-intl";
import styles from "./form.module.css";

// The button that submits an admin form: disabled and "Saving…" while the
// save is in progress (F-08 AC-029, screen 10).
export function SaveButton({ saving }: { saving: boolean }) {
  const t = useTranslations("Admin.Form");
  return (
    <button type="submit" className={styles.primary} disabled={saving}>
      {saving ? t("saving") : t("save")}
    </button>
  );
}
