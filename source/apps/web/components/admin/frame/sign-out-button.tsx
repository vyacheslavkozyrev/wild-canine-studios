"use client";

import { signOut } from "next-auth/react";
import { useTranslations } from "next-intl";
import { SIGNED_OUT_PATH } from "../../../auth/paths";
import { useConfirmLeave } from "../form/unsaved-changes";
import styles from "./admin-frame.module.css";

// "Sign out" (F-08 AC-015): Auth.js ends the session and clears its cookie,
// then the browser lands on the sign-in page with "You're signed out.".
// Unsaved edits are confirmed first (AC-050).
export function SignOutButton() {
  const t = useTranslations("Admin.Frame");
  const confirmLeave = useConfirmLeave();
  return (
    <button
      type="button"
      className={styles.signOut}
      onClick={() =>
        confirmLeave(() => void signOut({ callbackUrl: SIGNED_OUT_PATH }))
      }
    >
      {t("signOut")}
    </button>
  );
}
