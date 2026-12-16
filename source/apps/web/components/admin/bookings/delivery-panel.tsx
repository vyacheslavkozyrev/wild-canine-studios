"use client";

import type { OrderHistoryEntry, ZipFailureReason, ZipState } from "@wcs/core";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatAdminDateTime } from "../../../site/format";
import formStyles from "../form/form.module.css";
import { MessageBand } from "../form/message-band";
import { useAdminSave } from "../form/use-admin-save";
import styles from "./bookings.module.css";

// The delivery section of a paid booking's Photos page (F-20 AC-023, AC-028,
// AC-029, AC-046; screens 09, 10, 11): the zip with its state, "Build the zip
// again" (only for a failed zip, otherwise disabled with its reason), the
// delivery email with "Resend", the notice when the zip queue is not set up
// and the history. A press sends one request, shows its result and refreshes
// the page. Codes only; no link, file name or address is shown.

/** What the panel shows: the shape of the server's `DeliveryView` (a client file never imports `@wcs/server`). */
export interface DeliveryView {
  readonly zipState: ZipState;
  readonly zipReason?: ZipFailureReason | undefined;
  readonly zipSizeBytes?: number | undefined;
  readonly zipReadyAt?: string | undefined;
  readonly emailState?: "sent" | "failed" | undefined;
  readonly emailReason?: string | undefined;
  readonly emailSentAt?: string | undefined;
  readonly queueConfigured: boolean;
  readonly history: readonly OrderHistoryEntry[];
}

/** The key the result message is kept under; the hook's own field. */
const ACTION = "action";

const MEGABYTE = 1024 * 1024;

/** `412 MB`, or `1.2 GB` from a gigabyte up; a size is only shown, never computed with. */
function formatSize(bytes: number): string {
  if (bytes >= 1024 * MEGABYTE) {
    return `${(bytes / (1024 * MEGABYTE)).toFixed(1)} GB`;
  }
  return `${Math.max(1, Math.round(bytes / MEGABYTE))} MB`;
}

type Result =
  | { readonly kind: "idle" }
  | { readonly kind: "sending" }
  | { readonly kind: "done"; readonly message: string }
  | { readonly kind: "refused"; readonly message: string };

function useDeliveryAction(
  url: string,
  success: string,
  failure: (code: string) => string,
  codes: readonly string[],
) {
  const router = useRouter();
  const [done, setDone] = useState<string | null>(null);
  const saving = useAdminSave<unknown>({
    url,
    method: "POST",
    fields: [ACTION],
    refusedStatuses: [502, 503],
    onSaved: () => {
      setDone(success);
      router.refresh();
    },
    refusal: (code) => ({
      field: ACTION,
      message: failure(codes.includes(code) ? code : "unavailable"),
    }),
  });
  const refused = saving.fieldErrors[ACTION];
  const result: Result = saving.saving
    ? { kind: "sending" }
    : saving.state === "failed"
      ? { kind: "refused", message: failure("unavailable") }
      : refused !== undefined
        ? { kind: "refused", message: refused }
        : done !== null && saving.state === "saved"
          ? { kind: "done", message: done }
          : { kind: "idle" };
  return {
    result,
    press: () => {
      if (!saving.saving) void saving.save({});
    },
  };
}

function ResultBand({ result }: { result: Result }) {
  if (result.kind === "done") {
    return <MessageBand tone="success">{result.message}</MessageBand>;
  }
  if (result.kind === "refused") {
    return <MessageBand tone="error">{result.message}</MessageBand>;
  }
  return null;
}

export function DeliveryPanel({
  bookingId,
  delivery,
}: {
  bookingId: string;
  delivery: DeliveryView;
}) {
  const t = useTranslations("Admin.Bookings.delivery");
  const base = `/api/admin/bookings/${encodeURIComponent(bookingId)}/delivery`;
  const rebuild = useDeliveryAction(
    `${base}/rebuild`,
    t("rebuild.done"),
    (code) => t(`rebuild.errors.${code}`),
    ["not_paid", "not_failed"],
  );
  const resend = useDeliveryAction(
    `${base}/resend-email`,
    t("resend.done"),
    (code) => t(`resend.errors.${code}`),
    ["not_paid", "not_configured", "send_failed"],
  );
  const { zipState, emailState } = delivery;
  const canRebuild = zipState === "failed" || zipState === "none";
  const preparingStuck = zipState === "preparing" && !delivery.queueConfigured;
  const zipDetail =
    zipState === "ready" && delivery.zipReadyAt !== undefined
      ? t("zip.ready", {
          size:
            delivery.zipSizeBytes === undefined
              ? "—"
              : formatSize(delivery.zipSizeBytes),
          at: formatAdminDateTime(delivery.zipReadyAt),
        })
      : zipState === "failed" && delivery.zipReason !== undefined
        ? t("reason", { code: delivery.zipReason })
        : preparingStuck
          ? t("zip.queueOff")
          : null;
  const emailNotSent = emailState === "failed";
  const emailDetail =
    emailState === "sent" && delivery.emailSentAt !== undefined
      ? formatAdminDateTime(delivery.emailSentAt)
      : emailNotSent && delivery.emailReason !== undefined
        ? t("reason", { code: delivery.emailReason })
        : null;
  const queuedAt = delivery.history.find(
    (entry) => entry.kind === "zip_queued",
  )?.at;
  const dated = delivery.history.map(
    (entry) =>
      `${formatAdminDateTime(entry.at)} · ${t(`history.${entry.kind}`, { code: entry.reason ?? "unknown" })}`,
  );
  if (preparingStuck && queuedAt !== undefined) {
    dated.push(
      `${formatAdminDateTime(queuedAt)} · ${t("history.zip_not_started")}`,
    );
  }
  /** The neutral sand pill when nothing has happened yet (no tone), else the tone's. */
  const pillClass = (tone?: "preparing" | "ready" | "failed") =>
    tone === undefined
      ? styles.deliveryPill
      : `${styles.deliveryPill} ${styles[`deliveryPill_${tone}`]}`;
  const reasonId = `rebuild-zip-reason-${bookingId}`;
  return (
    <section className={styles.deliveryPanel} aria-labelledby={`${reasonId}-h`}>
      <h2 id={`${reasonId}-h`} className={styles.deliveryTitle}>
        {t("title")}
      </h2>
      <div className={styles.deliveryRow}>
        <p className={styles.deliveryLabel}>{t("zip.label")}</p>
        <span className={pillClass(zipState === "none" ? undefined : zipState)}>
          {t(`zip.states.${zipState}`)}
        </span>
        {zipDetail === null ? null : (
          <span className={styles.muted}>{zipDetail}</span>
        )}
        <div className={styles.deliveryAction}>
          <button
            type="button"
            className={formStyles.secondary}
            aria-describedby={canRebuild ? undefined : reasonId}
            disabled={!canRebuild || rebuild.result.kind === "sending"}
            onClick={rebuild.press}
          >
            {rebuild.result.kind === "sending"
              ? t("rebuild.sending")
              : t(zipState === "failed" ? "rebuild.again" : "rebuild.button")}
          </button>
          {canRebuild ? null : (
            <p id={reasonId} className={styles.muted}>
              {t("rebuild.disabled")}
            </p>
          )}
        </div>
      </div>
      <ResultBand result={rebuild.result} />
      <div className={styles.deliveryRow}>
        <p className={styles.deliveryLabel}>{t("email.label")}</p>
        <span
          className={pillClass(
            emailState === undefined
              ? undefined
              : emailNotSent
                ? "failed"
                : "ready",
          )}
        >
          {emailState === undefined
            ? t("email.states.none")
            : t(`email.states.${emailState}`)}
        </span>
        {emailDetail === null ? null : (
          <span className={styles.muted}>{emailDetail}</span>
        )}
        <div className={styles.deliveryAction}>
          <button
            type="button"
            className={formStyles.secondary}
            disabled={resend.result.kind === "sending"}
            onClick={resend.press}
          >
            {resend.result.kind === "sending"
              ? t("resend.sending")
              : t("resend.button")}
          </button>
        </div>
      </div>
      <ResultBand result={resend.result} />
      {emailNotSent ? (
        <MessageBand tone="error">
          {t("email.notSent", {
            code: delivery.emailReason ?? "unknown",
          })}
        </MessageBand>
      ) : null}
      {preparingStuck ? (
        <MessageBand tone="info">{t("queueOff")}</MessageBand>
      ) : null}
      <h3 className={styles.deliveryHistoryTitle}>{t("history.title")}</h3>
      <ul className={styles.deliveryHistory}>
        {dated.map((line, index) => (
          <li key={`${index}-${line}`}>{line}</li>
        ))}
      </ul>
    </section>
  );
}
