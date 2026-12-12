"use client";

import type { TimeBand } from "@wcs/core";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  agreedInstant,
  approvalDefaults,
  deadlineAfter,
  isBeforeToday,
} from "../../../site/approval-time";
import {
  formatAdminDate,
  formatAdminDeadline,
  formatDollars,
  formatSlotTime,
} from "../../../site/format";
import { AdminField } from "../form/field";
import formStyles from "../form/form.module.css";
import { MessageBand } from "../form/message-band";
import { useAdminSave, type Problem } from "../form/use-admin-save";
import styles from "./bookings.module.css";

// "Approve and send the deposit link" (F-16 AC-007 to AC-011, AC-039, screens
// 03, 04, 05 and 12). A Standard or Gotcha Day booking gets the date and time
// (Chicago) prefilled from the first preferred choice and freely editable; a
// holiday booking shows its held slot and no time field. The rules are
// `core`'s, through the route: a refusal is shown beside its field and nothing
// is sent. The success and the "email not sent" notice never name the address.

const FIELDS = ["date", "time"] as const;
/** Codes that refuse the approval as a whole, shown in the red banner. */
const FORM_CODES = [
  "transition_not_allowed",
  "client_release_missing",
  "not_found",
  "agreed_time_not_allowed",
];

export interface ApprovePanelProps {
  readonly bookingId: string;
  /** The held slot of a holiday booking, which has no time field. */
  readonly holidaySlot?: { readonly date: string; readonly startTime: string };
  readonly firstChoice?: { readonly date: string; readonly band: TimeBand };
  readonly depositCents: number;
  readonly depositWaitHours: number;
  /** The instant the page was read, the base of the deadline note. */
  readonly now: string;
  /** False when the server has no Stripe settings (screen 12). */
  readonly paymentsConfigured: boolean;
}

function NotConfigured({ reason }: { reason: string }) {
  const t = useTranslations("Admin.Bookings.approve");
  return (
    <div className={styles.approveOff}>
      <div className={styles.warn} role="alert">
        <p className={styles.warnTitle}>{t("notConfiguredTitle")}</p>
        <p>{t("notConfiguredText")}</p>
      </div>
      <button
        type="button"
        className={styles.disabled}
        disabled
        aria-describedby="approve-off-reason"
      >
        {t("submit")}
      </button>
      <p id="approve-off-reason" className={styles.reason}>
        {reason}
      </p>
    </div>
  );
}

export function ApprovePanel(props: ApprovePanelProps) {
  const router = useRouter();
  const t = useTranslations("Admin.Bookings.approve");
  const tb = useTranslations("Admin.Bookings");
  const { holidaySlot, firstChoice } = props;
  const defaults =
    holidaySlot === undefined && firstChoice !== undefined
      ? approvalDefaults(firstChoice)
      : { date: "", time: "" };
  const [values, setValues] = useState(defaults);
  const [done, setDone] = useState(false);

  const answer = (field: (typeof FIELDS)[number], code: string): Problem => ({
    field,
    message: t(`errors.${code}` as "errors.required"),
  });
  const saving = useAdminSave<unknown>({
    url: `/api/admin/bookings/${encodeURIComponent(props.bookingId)}/approve`,
    method: "POST",
    fields: FIELDS,
    refusedStatuses: [502, 503],
    onSaved: () => {
      setDone(true);
      router.refresh();
    },
    refusals: (reply) => {
      const code = String(reply.error);
      const state = (field: string): Problem[] => [
        { field, message: t("failed") },
      ];
      switch (code) {
        case "email_not_sent":
          return state("emailNotSent");
        case "not_configured":
          return state("notConfigured");
        case "unavailable":
          return state("unavailable");
        case "time_in_past":
          return [
            ...(isBeforeToday(values.date, new Date(props.now))
              ? [answer("date", "pastDate")]
              : []),
            answer("time", code),
          ];
        case "required": {
          const empty = FIELDS.filter((f) => values[f] === "");
          return (empty.length === 0 ? ["time" as const] : empty).map((f) =>
            answer(f, code),
          );
        }
        case "invalid_time":
          return [answer("time", code)];
        case "invalid_input":
          return [answer("date", code)];
        default:
          return FORM_CODES.includes(code)
            ? [
                {
                  field: "form",
                  message: t(`errors.${code}` as "errors.required"),
                },
              ]
            : [];
      }
    },
  });

  const errors = saving.fieldErrors;
  if (!props.paymentsConfigured || errors.notConfigured !== undefined) {
    return <NotConfigured reason={t("disabledReason")} />;
  }

  const deadline = formatAdminDeadline(
    deadlineAfter(props.now, props.depositWaitHours),
  );
  const fieldRefused = FIELDS.some((f) => errors[f] !== undefined);
  const set = (patch: Partial<typeof values>) =>
    setValues((v) => ({ ...v, ...patch }));

  if (errors.emailNotSent !== undefined) {
    return (
      <div className={styles.action}>
        <MessageBand tone="error">{t("emailNotSent")}</MessageBand>
        <button
          type="button"
          className={formStyles.secondary}
          onClick={() => router.refresh()}
        >
          {t("showState")}
        </button>
      </div>
    );
  }
  if (done) {
    return (
      <div className={styles.action} aria-live="polite">
        <MessageBand tone="success">{t("approved")}</MessageBand>
      </div>
    );
  }

  return (
    <section className={styles.changeForm}>
      <h3 className={styles.sectionTitle}>{t("title")}</h3>
      <p className={styles.muted}>
        {t("lead", {
          amount: formatDollars(props.depositCents),
          hours: props.depositWaitHours,
        })}
      </p>
      <form
        className={styles.changeFields}
        aria-label={t("title")}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (saving.saving) return;
          const instant =
            holidaySlot === undefined
              ? agreedInstant(values.date, values.time)
              : undefined;
          void saving.save(
            instant === undefined ? {} : { agreedTime: instant },
          );
        }}
      >
        {holidaySlot === undefined ? (
          <>
            <div className={styles.changeRow}>
              <AdminField field="date" label={t("date")} error={errors.date}>
                {(control) => (
                  <input
                    {...control}
                    type="date"
                    required
                    value={values.date}
                    onChange={(event) => set({ date: event.target.value })}
                  />
                )}
              </AdminField>
              <AdminField field="time" label={t("time")} error={errors.time}>
                {(control) => (
                  <input
                    {...control}
                    type="time"
                    required
                    value={values.time}
                    onChange={(event) => set({ time: event.target.value })}
                  />
                )}
              </AdminField>
            </div>
            {firstChoice === undefined ? null : (
              <p className={styles.muted}>
                {t("prefilled", {
                  band: tb(`bands.${firstChoice.band}`),
                  start: formatSlotTime(approvalDefaults(firstChoice).time),
                })}
              </p>
            )}
            <p>
              {t("deadline", {
                deadline,
                hours: props.depositWaitHours,
              })}
            </p>
          </>
        ) : (
          <>
            <p>
              <span className={styles.label}>{t("agreedTime")}</span>{" "}
              {t("heldSlot", {
                time: `${formatAdminDate(holidaySlot.date)} · ${formatSlotTime(holidaySlot.startTime)}`,
              })}
            </p>
            <p className={styles.muted}>{t("holdNote")}</p>
            <p>{t("holidayDeadline", { deadline })}</p>
          </>
        )}
        <div className={styles.changeFooter}>
          <button
            type="submit"
            className={formStyles.primary}
            disabled={saving.saving}
          >
            {saving.saving ? t("sending") : t("submit")}
          </button>
          <button
            type="button"
            className={styles.cancel}
            onClick={() => setValues(defaults)}
          >
            {t("cancel")}
          </button>
        </div>
        <div aria-live="polite">
          {fieldRefused ? (
            <MessageBand tone="error">{t("refused")}</MessageBand>
          ) : null}
          {errors.form !== undefined ? (
            <MessageBand tone="error">
              {t("refusedGeneral")} {errors.form}
            </MessageBand>
          ) : null}
          {saving.state === "failed" || errors.unavailable !== undefined ? (
            <MessageBand tone="error">{t("failed")}</MessageBand>
          ) : null}
        </div>
      </form>
    </section>
  );
}
