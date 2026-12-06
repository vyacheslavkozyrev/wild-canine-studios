"use client";

import { signIn } from "next-auth/react";
import { useTranslations } from "next-intl";
import styles from "./sign-in.module.css";

// The one way in (F-08 AC-001): Auth.js's Google sign-in, coming back to the
// page first asked for, already checked by `safeReturnTo` (AC-004).
export function GoogleButton({ returnTo }: { returnTo: string }) {
  const t = useTranslations("Admin.SignIn");
  return (
    <button
      type="button"
      className={styles.google}
      onClick={() => void signIn("google", { callbackUrl: returnTo })}
    >
      <svg
        className={styles.googleIcon}
        viewBox="0 0 24 24"
        aria-hidden="true"
        focusable="false"
      >
        <circle cx="12" cy="12" r="11" />
        <path d="M15.5 9.2a4.4 4.4 0 1 0 0.9 3.3H12" />
      </svg>
      {t("button")}
    </button>
  );
}
