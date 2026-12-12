"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import formStyles from "../form/form.module.css";
import { MessageBand } from "../form/message-band";
import { useAdminSave } from "../form/use-admin-save";
import styles from "./bookings.module.css";

// "Resend pay link" on a booking awaiting its deposit (F-16 AC-014, screen
// 07): a new link replaces the old one, which stops working. Off, with its
// reason, when payments are not set up. The notices never name the address.

/** The key of the result notice; there is no control of this name. */
const RESULT = "result";

export function ResendPayLink({
  bookingId,
  paymentsConfigured,
}: {
  bookingId: string;
  paymentsConfigured: boolean;
}) {
  const router = useRouter();
  const t = useTranslations("Admin.Bookings.resend");
  const [sent, setSent] = useState(false);
  const saving = useAdminSave<unknown>({
    url: `/api/admin/bookings/${encodeURIComponent(bookingId)}/resend-pay-link`,
    method: "POST",
    fields: [RESULT],
    refusedStatuses: [502, 503],
    onSaved: () => {
      setSent(true);
      router.refresh();
    },
    refusals: (reply) => {
      const code = String(reply.error);
      const path = Array.isArray(reply.path) ? reply.path : [];
      const message =
        code === "email_not_sent"
          ? t("emailNotSent")
          : code === "not_found"
            ? t("notFound")
            : code === "not_configured"
              ? t("notConfigured")
              : code === "transition_not_allowed"
                ? path.includes("depositDeadline")
                  ? t("deadlinePassed")
                  : t("notAllowed")
                : t("failed");
      return [{ field: RESULT, message }];
    },
  });
  const result = saving.fieldErrors[RESULT];
  const off = !paymentsConfigured || result === t("notConfigured");

  return (
    <div className={styles.action}>
      <button
        type="button"
        className={off ? styles.disabled : formStyles.secondary}
        disabled={off || saving.saving}
        aria-describedby="resend-pay-link-note"
        onClick={() => {
          setSent(false);
          void saving.save({});
        }}
      >
        {saving.saving ? t("sending") : t("submit")}
      </button>
      <p id="resend-pay-link-note" className={styles.muted}>
        {off ? t("disabledReason") : t("hint")}
      </p>
      <div aria-live="polite">
        {sent && saving.state === "saved" ? (
          <MessageBand tone="success">{t("sent")}</MessageBand>
        ) : null}
        {result !== undefined ? (
          <MessageBand tone="error">{result}</MessageBand>
        ) : null}
        {saving.state === "failed" ? (
          <MessageBand tone="error">{t("failed")}</MessageBand>
        ) : null}
      </div>
    </div>
  );
}
