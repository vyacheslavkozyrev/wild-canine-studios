"use client";

import type { GalleryEmailStatus, GalleryHistoryEntry } from "@wcs/core";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { resendGalleryRequest } from "../../../lib/gallery-requests";
import {
  formatAdminDateTime,
  formatAdminInstantDay,
} from "../../../site/format";
import formStyles from "../form/form.module.css";
import { MessageBand } from "../form/message-band";
import { PasswordDialog } from "./password-dialog";
import { usePublishedResult } from "./published-result";
import styles from "./photos.module.css";

const KNOWN_ERRORS = ["password_not_held", "closed", "not_configured"];

/** The gallery state the page reads (the shape of the server's `SessionGallery`). */
export interface GalleryView {
  readonly state: "open" | "closed";
  readonly publishedAt: string;
  readonly closesAt: string;
  readonly email: GalleryEmailStatus;
  readonly history: readonly GalleryHistoryEntry[];
  readonly link?: string;
}

type Notice = { tone: "success" | "error" | "info"; text: string };

// The published state of the Photos page (F-18 AC-007, AC-009, AC-010, AC-035 to AC-039;
// screens 04 to 07): the link and the one-time password with Copy, the email status with
// Send again, Send link again, Change password, and the history. The password is held in the
// browser only (from publishing or changing it); after a reload it is hidden and not
// recoverable. A closed gallery offers neither action (AC-035).
export function GalleryPanel({
  bookingId,
  clientName,
  gallery,
  photoCount,
}: {
  bookingId: string;
  clientName: string;
  gallery: GalleryView;
  photoCount: number;
}) {
  const t = useTranslations("Admin.Photos.gallery");
  const router = useRouter();
  const published = usePublishedResult();
  const [changed, setChanged] = useState<string>();
  const [notice, setNotice] = useState<Notice | null>(null);
  const [copied, setCopied] = useState<"link" | "password" | null>(null);
  const [asking, setAsking] = useState(false);
  const busy = useRef(false);

  const open = gallery.state === "open";
  const password = changed ?? published?.password;
  const link = gallery.link ?? published?.link;
  const failed = gallery.email.state === "failed";
  const reason = gallery.email.reason ?? "unknown";

  const copy = async (what: "link" | "password", value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(what);
    } catch {
      setCopied(null);
      setNotice({ tone: "error", text: t("copyFailed") });
    }
  };

  const send = async (afterFailure: boolean) => {
    if (busy.current) return;
    busy.current = true;
    const outcome = await resendGalleryRequest(
      bookingId,
      afterFailure ? { password } : undefined,
    );
    busy.current = false;
    if (outcome.ok) {
      const sent = outcome.value.email.state === "sent";
      setNotice(
        sent
          ? { tone: "success", text: t(afterFailure ? "resent" : "linkResent") }
          : {
              tone: "error",
              text: t("resentNotSent", {
                reason: outcome.value.email.reason ?? "unknown",
              }),
            },
      );
      router.refresh();
      return;
    }
    setNotice({
      tone: "error",
      text: t(
        `error.${KNOWN_ERRORS.includes(outcome.code) ? outcome.code : "failed"}`,
      ),
    });
  };

  const sentAt = gallery.email.sentAt;
  const emailLine =
    gallery.email.state === "sent" && sentAt !== undefined
      ? t("emailLineSent", { when: formatAdminDateTime(sentAt) })
      : t("emailLineFailed");

  return (
    <section className={styles.gallery} aria-labelledby="gallery-title">
      <div className={styles.galleryHead}>
        <h2 id="gallery-title" className={styles.publishTitle}>
          {open ? t("open") : t("closed")}
        </h2>
        <p className={styles.publishText}>
          {t("facts", {
            published: formatAdminInstantDay(gallery.publishedAt),
            closes: formatAdminInstantDay(gallery.closesAt),
            count: photoCount,
          })}
        </p>
      </div>

      {open ? (
        failed ? (
          <div className={`${styles.notice} ${styles.noticeError}`}>
            <h3 className={styles.noticeTitle}>{t("emailFailed")}</h3>
            <p className={styles.noticeText}>{t("failedText", { reason })}</p>
            <p className={styles.noticeText}>{t("failedHint")}</p>
            <button
              type="button"
              className={formStyles.primary}
              onClick={() => void send(true)}
            >
              {t("sendAgain")}
            </button>
          </div>
        ) : (
          <MessageBand tone="success">{t("emailSent")}</MessageBand>
        )
      ) : (
        <p className={styles.publishText}>{t("closedText")}</p>
      )}

      {notice === null ? null : (
        <MessageBand tone={notice.tone}>{notice.text}</MessageBand>
      )}

      {open ? (
        <div className={styles.access}>
          <h3 className={styles.accessTitle}>{t("accessTitle")}</h3>
          <dl className={styles.accessList}>
            <dt>{t("link")}</dt>
            <dd className={styles.accessRow}>
              {link === undefined ? (
                <span>{t("linkMissing")}</span>
              ) : (
                <>
                  <code className={styles.secret}>{link}</code>
                  <button
                    type="button"
                    className={formStyles.secondary}
                    aria-label={t("copyLink")}
                    onClick={() => void copy("link", link)}
                  >
                    {copied === "link" ? t("copied") : t("copy")}
                  </button>
                </>
              )}
            </dd>
            <dt>{t("password")}</dt>
            <dd className={styles.accessRow}>
              {password === undefined ? (
                <>
                  <span
                    className={styles.secret}
                    aria-label={t("passwordHiddenLabel")}
                  >
                    ••••••••
                  </span>
                  <span className={styles.accessHint}>
                    {t("passwordHidden")}
                  </span>
                </>
              ) : (
                <>
                  <code className={styles.secret}>{password}</code>
                  <button
                    type="button"
                    className={formStyles.secondary}
                    aria-label={t("copyPassword")}
                    onClick={() => void copy("password", password)}
                  >
                    {copied === "password" ? t("copied") : t("copy")}
                  </button>
                  <span className={styles.accessHint}>{t("passwordOnce")}</span>
                </>
              )}
            </dd>
          </dl>
        </div>
      ) : null}

      <div className={styles.emailBlock}>
        <h3 className={styles.accessTitle}>{t("emailTitle")}</h3>
        <p className={styles.publishText}>{emailLine}</p>
        {open ? (
          <>
            <div className={styles.actions}>
              <button
                type="button"
                className={formStyles.secondary}
                onClick={() => void send(false)}
              >
                {t("sendLink")}
              </button>
              <button
                type="button"
                className={formStyles.secondary}
                onClick={() => setAsking(true)}
              >
                {t("changePassword")}
              </button>
            </div>
            <p className={styles.accessHint}>
              {failed ? t("failedActionsHint") : t("sendLinkHint")}
            </p>
          </>
        ) : null}
      </div>

      <div>
        <h3 className={styles.accessTitle}>{t("history")}</h3>
        <ul className={styles.history}>
          {gallery.history.map((entry, index) => (
            <li key={`${entry.at}-${index}`}>
              {formatAdminDateTime(entry.at)} ·{" "}
              {entry.kind === "published" && gallery.history.length === 1
                ? t(failed ? "historyPublishedFailed" : "historyPublishedSent")
                : t(`historyKind.${entry.kind}`)}
            </li>
          ))}
        </ul>
      </div>

      {asking ? (
        <PasswordDialog
          bookingId={bookingId}
          clientName={clientName}
          onCancel={() => setAsking(false)}
          onChanged={(result) => {
            setAsking(false);
            setChanged(result.password);
            setCopied(null);
            setNotice(
              result.email.state === "sent"
                ? { tone: "success", text: t("passwordChanged") }
                : {
                    tone: "error",
                    text: t("passwordChangedNotSent", {
                      reason: result.email.reason ?? "unknown",
                    }),
                  },
            );
            router.refresh();
          }}
        />
      ) : null}
    </section>
  );
}
