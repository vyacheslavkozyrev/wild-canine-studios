"use client";

import { useTranslations } from "next-intl";
import styles from "./form.module.css";

// The button that submits an admin form: disabled and "Saving…" while the
// save is in progress (F-08 AC-029, screen 10).
export function SaveButton(props: { saving: boolean; label?: string }) {
  const t = useTranslations("Admin.Form");
  return (
    <button type="submit" className={styles.primary} disabled={props.saving}>
      {props.saving ? t("saving") : (props.label ?? t("save"))}
    </button>
  );
}
