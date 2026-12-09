"use client";

import type { PricingSettingsDocument, ServiceDocument } from "@wcs/core";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { AdminField } from "../form/field";
import { MessageBand } from "../form/message-band";
import { SaveButton } from "../form/save-button";
import { useUnsavedChanges } from "../form/unsaved-changes";
import { useAdminSave } from "../form/use-admin-save";
import { formatDollars } from "../../../site/format";
import styles from "./referrals.module.css";

// The Discount rate form of `/admin/referrals` (F-13 AC-016, AC-020, AC-021;
// screens 01 and 08): one percent field, saved through the admin route. The
// rule is `core`'s; the form shows what the route answers and keeps the typed
// value.

export const RATE_URL = "/api/admin/referrals/rate";

const FIELD = "referralDiscountPercent";
const TITLE_ID = "discount-rate-title";

/** The percent as the route takes it: digits as a number, anything else as
 * typed, for `core` to refuse. */
function inputOf(value: string) {
  const text = value.trim();
  return { percent: /^\d+$/.test(text) ? Number(text) : value };
}

export function DiscountRateForm({
  percent,
  depositCents,
  services,
}: {
  /** The rate stored now. */
  percent: number;
  depositCents: number;
  /** The services the rate is checked against, to name a refused one. */
  services: readonly ServiceDocument[];
}) {
  const t = useTranslations("Admin.Referrals.rate");
  const [saved, setSaved] = useState(String(percent));
  const [value, setValue] = useState(saved);
  const saving = useAdminSave<PricingSettingsDocument>({
    url: RATE_URL,
    fields: [FIELD],
    onSaved: (document) => {
      const kept = String(document.referralDiscountPercent);
      setSaved(kept);
      setValue(kept);
    },
    refusal: (code, path) => {
      if (code === "invalid_percent") {
        return { field: FIELD, message: t("invalidPercent") };
      }
      if (code !== "price_below_deposit" || !Array.isArray(path)) {
        return undefined;
      }
      // The path names the first service in sort order that falls below.
      const service = services.find((entry) => entry.id === path[1]);
      if (service === undefined) return undefined;
      return {
        field: FIELD,
        message: t("belowDeposit", {
          name: service.name.en,
          deposit: formatDollars(depositCents),
        }),
      };
    },
  });
  const dirty = value !== saved;
  useUnsavedChanges(dirty);

  return (
    <form
      className={styles.rate}
      aria-labelledby={TITLE_ID}
      onSubmit={(event) => {
        event.preventDefault();
        void saving.save(inputOf(value));
      }}
    >
      <h2 className={styles.rateTitle} id={TITLE_ID}>
        {t("title")}
      </h2>
      {saving.state === "saved" && !dirty ? (
        <MessageBand tone="success">{t("saved")}</MessageBand>
      ) : null}
      <AdminField
        field={FIELD}
        label={t("label")}
        note={t("note")}
        error={saving.fieldErrors[FIELD]}
      >
        {(control) => (
          <div className={styles.rateField}>
            <input
              {...control}
              className={`${control.className} ${styles.rateInput}`}
              inputMode="numeric"
              value={value}
              onChange={(event) => setValue(event.target.value)}
            />
            <span className={styles.rateUnit} aria-hidden="true">
              {t("unit")}
            </span>
          </div>
        )}
      </AdminField>
      {saving.formError === null ? null : (
        <MessageBand tone="error">{saving.formError}</MessageBand>
      )}
      <div>
        <SaveButton saving={saving.saving} label={t("save")} />
      </div>
    </form>
  );
}
