import Image from "next/image";
import type { ReactNode } from "react";
import { adminTranslator } from "../../../i18n/admin";
import { LeaveLink, UnsavedChangesProvider } from "../form/unsaved-changes";
import { AdminMenu } from "./admin-menu";
import { AdminNav } from "./admin-nav";
import { SignOutButton } from "./sign-out-button";
import styles from "./admin-frame.module.css";

// The admin frame (F-08 AC-016, screen 03): the top bar with the mark,
// "Wild Canine" and the "Admin" tag, "View site", the Google name (never the
// email) and "Sign out"; the side navigation; the page in `main`. Below
// 1024 px the navigation, "View site", the name and "Sign out" are in the
// phone menu instead (AC-017, screens 04 and 05). Its links and "Sign out"
// ask before leaving a form with unsaved edits (AC-050).
export function AdminFrame({
  name,
  reviewsWaiting = null,
  children,
}: {
  name: string | null;
  /** Reviews waiting for a check, or `null` when not known (F-22 AC-027). */
  reviewsWaiting?: number | null;
  children: ReactNode;
}) {
  const t = adminTranslator();
  return (
    <UnsavedChangesProvider>
      <div className={styles.frame}>
        <AdminMenu
          waiting={reviewsWaiting}
          bar={
            <>
              <p className={styles.brand}>
                <Image src="/brand/mark.svg" alt="" width={40} height={40} />
                <span className={styles.logoName}>{t("Brand.logoName")}</span>
                <span className={styles.tag}>{t("Brand.tag")}</span>
              </p>
              <div className={styles.account}>
                {/* The public site has its own root layout: Next.js loads it in full. */}
                <LeaveLink className={styles.viewSite} href="/">
                  {t("Frame.viewSite")}
                </LeaveLink>
                {name === null ? null : (
                  <p className={styles.name}>
                    <span className={styles.hiddenText}>
                      {t("Frame.signedInAs", { name })}
                    </span>
                    <span aria-hidden="true">{name}</span>
                  </p>
                )}
                <SignOutButton />
              </div>
            </>
          }
          account={
            <>
              <LeaveLink className={styles.viewSite} href="/">
                {t("Frame.viewSite")}
              </LeaveLink>
              {name === null ? null : (
                <p className={styles.menuName}>
                  {t("Frame.signedInAs", { name })}
                </p>
              )}
              <SignOutButton />
            </>
          }
        >
          <AdminNav waiting={reviewsWaiting} />
        </AdminMenu>
        <main className={styles.content}>{children}</main>
      </div>
    </UnsavedChangesProvider>
  );
}
