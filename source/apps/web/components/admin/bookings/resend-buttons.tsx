"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import formStyles from "../form/form.module.css";
import { MessageBand } from "../form/message-band";
import { useAdminSave } from "../form/use-admin-save";
import styles from "./bookings.module.css";

// "Resend link" for a missing adult (a signed adult has none) and "Resend copy" for a signed release
// (F-15 AC-033, screen 15). A button that cannot act is disabled and says why
// beside it; a press sends one request (through `useAdminSave`, the only
// sender of the admin forms), shows its result and refreshes the page. The
// routes' codes: 409 `link_closed`, 502 `send_failed` (the old link
// is already dead), 503 `unavailable`, 404 `not_found`.

type State =
  | { readonly kind: "idle" }
  | { readonly kind: "sending" }
  | { readonly kind: "done"; readonly message: string }
  | { readonly kind: "refused"; readonly message: string };

/** The key the result message is kept under; the hook's own field. */
const ACTION = "action";

function useResend(
  url: string,
  body: unknown,
  success: () => string,
  failure: (code: string) => string,
) {
  const router = useRouter();
  const [done, setDone] = useState<string | null>(null);
  const saving = useAdminSave<unknown>({
    url,
    method: "POST",
    fields: [ACTION],
    refusedStatuses: [502, 503],
    onSaved: () => {
      setDone(success());
      router.refresh();
    },
    refusal: (code) => ({
      field: ACTION,
      message: failure(
        ["link_closed", "send_failed", "not_found"].includes(code)
          ? code
          : "unavailable",
      ),
    }),
  });
  const refused = saving.fieldErrors[ACTION];
  const state: State = saving.saving
    ? { kind: "sending" }
    : saving.state === "failed"
      ? { kind: "refused", message: failure("unavailable") }
      : refused !== undefined
        ? { kind: "refused", message: refused }
        : done !== null && saving.state === "saved"
          ? { kind: "done", message: done }
          : { kind: "idle" };
  return {
    state,
    press: () => {
      if (!saving.saving) void saving.save(body);
    },
  };
}

function Result({ state }: { state: State }) {
  if (state.kind === "done") {
    return <MessageBand tone="success">{state.message}</MessageBand>;
  }
  if (state.kind === "refused") {
    return <MessageBand tone="error">{state.message}</MessageBand>;
  }
  return null;
}

export function ResendLinkButton({
  bookingId,
  adultIndex,
  name,
  email,
}: {
  bookingId: string;
  adultIndex: number;
  name: string;
  email: string;
}) {
  const t = useTranslations("Admin.Bookings");
  const { state, press } = useResend(
    `/api/admin/bookings/${encodeURIComponent(bookingId)}/resend-link`,
    { adultIndex },
    () => t("actions.linkResent", { email }),
    (code) => t(`actions.errors.${code}`),
  );
  return (
    <div className={styles.action}>
      <button
        type="button"
        className={formStyles.secondary}
        aria-label={t("actions.resendLinkLabel", { name })}
        disabled={state.kind === "sending"}
        onClick={press}
      >
        {state.kind === "sending"
          ? t("actions.linkSending")
          : t("actions.resendLink")}
      </button>
      <Result state={state} />
    </div>
  );
}

export function ResendCopyButton({
  bookingId,
  releaseId,
  name,
  copySent,
}: {
  bookingId: string;
  releaseId: string;
  name: string;
  copySent: boolean;
}) {
  const t = useTranslations("Admin.Bookings");
  const { state, press } = useResend(
    `/api/admin/bookings/${encodeURIComponent(bookingId)}/resend-copy`,
    { releaseId },
    () => t("actions.copyQueued"),
    (code) => t(`actions.errors.${code}`),
  );
  const reasonId = `resend-copy-${releaseId}`;
  return (
    <div className={styles.action}>
      <button
        type="button"
        className={formStyles.secondary}
        aria-label={t("actions.resendCopyLabel", { name })}
        aria-describedby={copySent ? reasonId : undefined}
        disabled={copySent || state.kind === "sending"}
        onClick={press}
      >
        {state.kind === "sending"
          ? t("actions.copySending")
          : t("actions.resendCopy")}
      </button>
      {copySent ? (
        <p id={reasonId} className={styles.muted}>
          {t("actions.copySentDisabled")}
        </p>
      ) : null}
      <Result state={state} />
    </div>
  );
}
