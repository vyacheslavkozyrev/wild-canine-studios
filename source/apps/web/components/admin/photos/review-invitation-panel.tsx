"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  resendReviewInvitationRequest,
  type ResendOutcome,
} from "../../../lib/review-invitation-requests";
import { formatAdminInstantDay } from "../../../site/format";
import { MessageBand } from "../form/message-band";
import formStyles from "../form/form.module.css";
import styles from "./review-invitation-panel.module.css";

/** What the panel shows: the shape of the server's `InvitationView` (a client file never imports `@wcs/server`). */
export interface InvitationData {
  readonly status: "none" | "invited" | "submitted" | "published" | "removed";
  readonly sentAt?: string | undefined;
  readonly failureCode?: string | undefined;
  readonly submittedAt?: string | undefined;
  readonly canResend: boolean;
}

const KNOWN_REFUSALS = ["not_found", "transition_not_allowed", "unavailable"];

// The review invitation panel of the Photos page (F-22 AC-003, AC-005; screen 15): whether the
// invitation went, why not, and Resend, which is off once the client has reviewed, with its
// reason beside it. A press sends one request, shows the result and refreshes the page. Only
// codes and dates are shown; the link and its token never are.
export function ReviewInvitationPanel({
  bookingId,
  invitation,
  closesAt,
}: {
  bookingId: string;
  invitation: InvitationData;
  closesAt?: string | undefined;
}) {
  const t = useTranslations("Admin.Photos.reviewInvitation");
  const router = useRouter();
  const busy = useRef(false);
  const [sending, setSending] = useState(false);
  const [outcome, setOutcome] = useState<ResendOutcome | null>(null);
  const reasonId = `review-invitation-reason-${bookingId}`;

  const press = async () => {
    if (busy.current) return;
    busy.current = true;
    setSending(true);
    const result = await resendReviewInvitationRequest(bookingId);
    busy.current = false;
    setSending(false);
    setOutcome(result);
    router.refresh();
  };

  const { status } = invitation;
  const received = status !== "none" && status !== "invited";
  const notSent = status === "invited" && invitation.failureCode !== undefined;
  const sent = status === "invited" && !notSent;
  const pill = received
    ? t("states.received")
    : notSent
      ? t("states.notSent")
      : sent
        ? t("states.sent")
        : t("states.none");
  const tone = received || sent ? styles.pillOk : notSent ? styles.pillBad : "";

  return (
    <section className={styles.panel} aria-labelledby={`${reasonId}-h`}>
      <h2 id={`${reasonId}-h`} className={styles.title}>
        {t("title")}
      </h2>
      <div className={styles.row}>
        <span className={`${styles.pill} ${tone}`}>{pill}</span>
        <p className={styles.detail}>
          {received
            ? invitation.submittedAt === undefined
              ? t("receivedHint")
              : `${t("submittedOn", {
                  date: formatAdminInstantDay(invitation.submittedAt),
                })} ${t("receivedHint")}`
            : notSent
              ? t("reason", { code: invitation.failureCode ?? "unknown" })
              : sent && invitation.sentAt !== undefined
                ? closesAt === undefined
                  ? t("sentOn", {
                      date: formatAdminInstantDay(invitation.sentAt),
                    })
                  : t("sentUntil", {
                      date: formatAdminInstantDay(invitation.sentAt),
                      closes: formatAdminInstantDay(closesAt),
                    })
                : t("noneHint")}
        </p>
      </div>
      <div className={styles.action}>
        <button
          type="button"
          className={formStyles.secondary}
          aria-describedby={invitation.canResend ? undefined : reasonId}
          disabled={!invitation.canResend || sending}
          onClick={() => void press()}
        >
          {sending ? t("sending") : t("resend")}
        </button>
        {invitation.canResend ? (
          <p className={styles.note}>{t("newLink")}</p>
        ) : (
          <p id={reasonId} className={styles.disabledReason}>
            {t("disabled")}
          </p>
        )}
      </div>
      {outcome === null ? null : outcome.kind === "failed" ? (
        <MessageBand tone="error">
          {t("result.failed", { code: outcome.code })}
        </MessageBand>
      ) : outcome.kind === "refused" ? (
        <MessageBand tone="error">
          {t(
            `result.${KNOWN_REFUSALS.includes(outcome.code) ? outcome.code : "unavailable"}`,
          )}
        </MessageBand>
      ) : (
        <MessageBand tone="success">{t(`result.${outcome.kind}`)}</MessageBand>
      )}
    </section>
  );
}
