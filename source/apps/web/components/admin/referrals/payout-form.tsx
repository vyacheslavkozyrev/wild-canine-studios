"use client";

import type { PayoutDocument } from "@wcs/core";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatDollars } from "../../../site/format";
import { ErrorSummary } from "../form/error-summary";
import { MessageBand } from "../form/message-band";
import { SaveButton } from "../form/save-button";
import { AdminTextInput } from "../form/text-input";
import { useUnsavedChanges } from "../form/unsaved-changes";
import { useAdminSave } from "../form/use-admin-save";
import styles from "./referrals.module.css";

// The "Record a payout" form of a referrer's page (F-13 AC-016 to AC-019,
// AC-023; screens 06, 07 and 09): date, amount in dollars and an optional
// note, saved through the payouts route. Every rule is `core`'s; the form
// shows what it answers, keeps the typed values and sends one request per
// press. With nothing owed it is replaced by a bar saying so.

const FIELDS = ["date", "amount", "note"] as const;

/** The path `core` names for the amount; its field is `amount`. */
const AMOUNT_PATH = "amountCents";

export function PayoutForm({
  referrerId,
  owedCents,
  today,
}: {
  referrerId: string;
  owedCents: number;
  /** Today's date in Chicago time, `YYYY-MM-DD`. */
  today: string;
}) {
  const router = useRouter();
  const t = useTranslations("Admin");
  const [values, setValues] = useState({ date: today, amount: "", note: "" });
  const owed = formatDollars(owedCents);
  const saving = useAdminSave<PayoutDocument>({
    url: `/api/admin/referrals/${encodeURIComponent(referrerId)}/payouts`,
    method: "POST",
    fields: FIELDS,
    onSaved: () => {
      setValues((v) => ({ ...v, amount: "", note: "" }));
      router.refresh();
    },
    refusal: (code, path) => {
      const field = Array.isArray(path) ? String(path[0]) : undefined;
      if (field === AMOUNT_PATH) {
        const key = `Errors.${code}`;
        return {
          field: "amount",
          message:
            code === "payout_exceeds_owed"
              ? t("Referrals.payout.errors.exceeds", { owed })
              : t.has(key)
                ? t(key)
                : t("Errors.invalid_amount"),
        };
      }
      return field === "date" && code === "invalid_date"
        ? { field, message: t("Referrals.payout.errors.date") }
        : undefined;
    },
  });
  const dirty =
    values.date !== today || values.amount !== "" || values.note !== "";
  useUnsavedChanges(dirty);

  if (owedCents === 0) {
    return <p className={styles.nothingOwed}>{t("Referrals.payout.none")}</p>;
  }

  const label = (field: string) => t(`Referrals.payout.${field}`);
  const errorLabels = FIELDS.filter(
    (field) => saving.fieldErrors[field] !== undefined,
  ).map(label);
  const text = (field: (typeof FIELDS)[number], hint?: string) => (
    <AdminTextInput
      field={field}
      label={label(field)}
      {...(hint === undefined ? {} : { hint })}
      {...(field === "note" ? { optional: true } : {})}
      error={saving.fieldErrors[field]}
      value={values[field]}
      onChange={(value) => setValues((v) => ({ ...v, [field]: value }))}
    />
  );

  return (
    <section className={styles.listSection}>
      <h2 className={styles.listTitle}>{label("title")}</h2>
      <form
        className={styles.payoutForm}
        aria-label={label("title")}
        onSubmit={(event) => {
          event.preventDefault();
          if (saving.saving) return;
          void saving.save(values);
        }}
      >
        <ErrorSummary labels={errorLabels} />
        <div className={styles.payoutFields}>
          {text("date", label("dateHint"))}
          {text("amount", t("Referrals.payout.amountHint", { owed }))}
          {text("note")}
        </div>
        <p className={styles.payoutNote}>{label("immutable")}</p>
        {saving.state === "saved" && !dirty ? (
          <MessageBand tone="success">{label("recorded")}</MessageBand>
        ) : null}
        {saving.formError === null ? null : (
          <MessageBand tone="error">{saving.formError}</MessageBand>
        )}
        <div className={styles.payoutFooter}>
          <SaveButton saving={saving.saving} label={label("record")} />
        </div>
      </form>
    </section>
  );
}
