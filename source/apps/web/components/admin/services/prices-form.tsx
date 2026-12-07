"use client";

import {
  priceAfterReferralDiscount,
  type PricingSettingsDocument,
  type ServiceDocument,
} from "@wcs/core";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ErrorSummary } from "../form/error-summary";
import { AdminField } from "../form/field";
import { MessageBand } from "../form/message-band";
import { SaveButton } from "../form/save-button";
import { useUnsavedChanges } from "../form/unsaved-changes";
import { useAdminSave } from "../form/use-admin-save";
import { dollarsText, formatDollars } from "../../../site/format";
import styles from "./services.module.css";

// The Prices and delivery form of `/admin/services` (F-11 AC-017 to AC-020,
// AC-025; screens 01, 03 and 13): the deposit, the extra photo price and the
// delivery time, saved through the admin route. Every rule is `core`'s; the
// form shows what the route answers and keeps the typed values.

export const PRICES_URL = "/api/admin/pricing";

const FIELDS = ["depositCents", "extraPhotoCents", "deliveryDays"] as const;
type Field = (typeof FIELDS)[number];
type Values = Readonly<Record<Field, string>>;

/** The label's key of each field, under `Services.prices`. */
const LABELS: Readonly<Record<Field, string>> = {
  depositCents: "deposit",
  extraPhotoCents: "extraPhoto",
  deliveryDays: "deliveryDays",
};

function valuesOf(settings: PricingSettingsDocument): Values {
  return {
    depositCents: dollarsText(settings.depositCents),
    extraPhotoCents: dollarsText(settings.extraPhotoCents),
    deliveryDays: String(settings.deliveryDays),
  };
}

/** The values as the route takes them: the amounts as typed; a delivery
 * time that is not digits is sent as typed, for `core` to refuse. */
function inputOf(values: Values) {
  const days = values.deliveryDays.trim();
  return {
    deposit: values.depositCents,
    extraPhoto: values.extraPhotoCents,
    deliveryDays: /^\d+$/.test(days) ? Number(days) : values.deliveryDays,
  };
}

export function PricesForm({
  settings,
  services,
}: {
  settings: PricingSettingsDocument;
  /** The services the deposit is checked against, to name a refused one. */
  services: readonly ServiceDocument[];
}) {
  const t = useTranslations("Admin");
  const [stored, setStored] = useState(settings);
  const [saved, setSaved] = useState(() => valuesOf(settings));
  const [values, setValues] = useState(saved);
  const saving = useAdminSave<PricingSettingsDocument>({
    url: PRICES_URL,
    fields: FIELDS,
    onSaved: (document) => {
      const kept = valuesOf(document);
      setStored(document);
      setSaved(kept);
      setValues(kept);
    },
    refusal: (code, path) => {
      // The settings are gone (F-07 T012): nothing to fix in a field.
      if (code === "not_found") return "failed";
      if (code !== "price_below_deposit" || !Array.isArray(path)) {
        return undefined;
      }
      // The path names the first service in sort order the deposit is above.
      const service = services.find((entry) => entry.id === path[1]);
      if (service === undefined) return undefined;
      const price = priceAfterReferralDiscount(
        service.priceCents,
        stored.referralDiscountPercent,
      );
      if (!price.ok) return undefined;
      return {
        field: "depositCents",
        message: t("Services.prices.depositAboveService", {
          name: service.name.en,
          price: formatDollars(price.value),
        }),
      };
    },
  });
  const dirty = FIELDS.some((field) => values[field] !== saved[field]);
  useUnsavedChanges(dirty);

  const label = (field: Field) => t(`Services.prices.${LABELS[field]}`);
  const change = (field: Field) => (value: string) =>
    setValues((v) => ({ ...v, [field]: value }));

  const amount = (field: Field, note?: string) => (
    <AdminField
      field={field}
      label={label(field)}
      hint={t("Services.prices.amountHint")}
      note={note}
      error={saving.fieldErrors[field]}
    >
      {(control) => (
        <div className={styles.unitField}>
          <span className={styles.prefix} aria-hidden="true">
            {t("Services.prices.currency")}
          </span>
          <input
            {...control}
            className={`${control.className} ${styles.amountInput}`}
            inputMode="decimal"
            value={values[field]}
            onChange={(event) => change(field)(event.target.value)}
          />
        </div>
      )}
    </AdminField>
  );

  return (
    <form
      className={styles.prices}
      aria-labelledby="prices-title"
      onSubmit={(event) => {
        event.preventDefault();
        void saving.save(inputOf(values));
      }}
    >
      <h2 className={styles.pricesTitle} id="prices-title">
        {t("Services.prices.title")}
      </h2>
      {saving.state === "saved" && !dirty ? (
        <MessageBand tone="success">{t("Form.saved")}</MessageBand>
      ) : null}
      <ErrorSummary
        labels={FIELDS.filter(
          (field) => saving.fieldErrors[field] !== undefined,
        ).map(label)}
      />
      <div className={styles.amounts}>
        {amount("depositCents", t("Services.prices.depositNote"))}
        {amount("extraPhotoCents")}
      </div>
      <div className={styles.days}>
        <AdminField
          field="deliveryDays"
          label={label("deliveryDays")}
          hint={t("Services.prices.daysHint")}
          note={t("Services.prices.deliveryDaysNote")}
          error={saving.fieldErrors.deliveryDays}
        >
          {(control) => (
            <div className={styles.unitField}>
              <input
                {...control}
                className={`${control.className} ${styles.daysInput}`}
                inputMode="numeric"
                value={values.deliveryDays}
                onChange={(event) => change("deliveryDays")(event.target.value)}
              />
              <span className={styles.suffix} aria-hidden="true">
                {t("Services.prices.days")}
              </span>
            </div>
          )}
        </AdminField>
      </div>
      {saving.formError === null ? null : (
        <MessageBand tone="error">{saving.formError}</MessageBand>
      )}
      <div className={styles.pricesFooter}>
        <SaveButton saving={saving.saving} label={t("Services.prices.save")} />
      </div>
    </form>
  );
}
