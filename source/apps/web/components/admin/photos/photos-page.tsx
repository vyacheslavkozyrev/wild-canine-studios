import type { SessionPhotosResult } from "@wcs/server";
import Link from "next/link";
import type { ReactNode } from "react";
import { adminTranslator } from "../../../i18n/admin";
import styles from "./photos.module.css";
import { DueLine, SessionHeader } from "./session-header";

type Shown = Exclude<SessionPhotosResult, { kind: "not_found" | "error" }>;

// The Photos page of a session (F-17 AC-001 to AC-006, AC-034, AC-047;
// screens 01, 06 to 09): the booking, the due date, then the state notices. The
// upload area, the list and the remove dialog mount in `children`; a published
// gallery shows the notice and the read-only list (AC-041, screen 08). The workspace has a
// key so it stays mounted when publishing turns the page read-only: the one-time password
// it holds survives that switch (F-18 AC-007).
export function PhotosPage({
  result,
  bookingId,
  previewsConfigured,
  delivery,
  lifecycle,
  invitation,
  children,
}: {
  result: Shown;
  bookingId: string;
  previewsConfigured: boolean;
  /** The delivery section of a paid booking (F-20 screens 09 to 11). */
  delivery?: ReactNode;
  /** The gallery dates, payments and reminders (F-21 screens 06 to 09). */
  lifecycle?: ReactNode;
  /** The review invitation of a delivered booking (F-22 screen 15). */
  invitation?: ReactNode;
  children?: ReactNode;
}) {
  const t = adminTranslator();
  if (result.kind === "unavailable") {
    const { reason, booking } = result;
    return (
      <>
        <SessionHeader booking={booking} />
        <section className={styles.notice}>
          <h2 className={styles.noticeTitle}>
            {t("Photos.unavailable.title")}
          </h2>
          <p className={styles.noticeText}>{t("Photos.unavailable.text")}</p>
          <p className={styles.noticeText}>
            {t(`Photos.unavailable.reason.${reason}`)}
          </p>
          <Link
            className={styles.link}
            href={`/admin/bookings/${encodeURIComponent(bookingId)}`}
          >
            {t("Photos.unavailable.openBooking")}
          </Link>
        </section>
        {lifecycle}
      </>
    );
  }
  const { booking, dueDate, due, readOnly } = result.value;
  if (readOnly) {
    return (
      <>
        <SessionHeader booking={booking} />
        <section className={styles.notice}>
          <h2 className={styles.noticeTitle}>{t("Photos.published.title")}</h2>
          <p className={styles.noticeText}>{t("Photos.published.text")}</p>
        </section>
        {lifecycle}
        {delivery}
        {invitation}
        <div key="workspace" className={styles.workspace}>
          {children}
        </div>
      </>
    );
  }
  return (
    <>
      <SessionHeader booking={booking} />
      {dueDate !== undefined && due !== undefined ? (
        <DueLine
          dueDate={dueDate}
          due={due}
          deliveryDays={booking.deliveryDays}
        />
      ) : null}
      <h2 className={styles.heading}>{t("Photos.heading")}</h2>
      <p className={styles.intro}>
        {t("Photos.intro", { count: booking.photoCount })}
      </p>
      {previewsConfigured ? null : (
        <section className={`${styles.notice} ${styles.noticeWarn}`}>
          <h3 className={styles.noticeTitle}>{t("Photos.notSetUp.title")}</h3>
          <p className={styles.noticeText}>{t("Photos.notSetUp.text")}</p>
        </section>
      )}
      <div key="workspace" className={styles.workspace}>
        {children}
      </div>
    </>
  );
}
