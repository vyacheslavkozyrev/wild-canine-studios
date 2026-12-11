"use client";

import type { PartnerSharing, ReleaseChoice } from "@wcs/core";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AdminField } from "../form/field";
import formStyles from "../form/form.module.css";
import { MessageBand } from "../form/message-band";
import { AdminTextInput } from "../form/text-input";
import { useAdminSave } from "../form/use-admin-save";
import styles from "./bookings.module.css";

// "Record a change…" and its form (F-15 AC-035, AC-037, screens 15 and 16): a
// change the signer asked for in writing, for future use only. Every rule is
// `core`'s (the choice, the partner name, a date that is not in the future);
// the form shows each refusal beside its field, keeps what was typed, sends
// one request per press, and on success closes and refreshes the history.

const CHOICES: readonly ReleaseChoice[] = [
  "private",
  "pet_only",
  "portfolio_only",
  "full_promotion",
];
const FIELDS = ["releaseId", "choice", "receivedOn", "partnerName"] as const;

export interface ChangeSigner {
  readonly releaseId: string;
  readonly name: string;
}

/** The field a refusal of `core` belongs to, by its code. */
const FIELD_OF_CODE: Readonly<Record<string, (typeof FIELDS)[number]>> = {
  release_choice_required: "choice",
  invalid_date: "receivedOn",
  required: "receivedOn",
  partner_name_required: "partnerName",
  invalid_text: "partnerName",
};

export function ReleaseChangeForm({
  bookingId,
  signers,
}: {
  bookingId: string;
  signers: readonly ChangeSigner[];
}) {
  const router = useRouter();
  const t = useTranslations("Admin.Bookings.change");
  const tb = useTranslations("Admin.Bookings");
  const [open, setOpen] = useState(false);
  const first = signers[0]?.releaseId ?? "";
  const empty = {
    releaseId: first,
    choice: "",
    receivedOn: "",
    share: false,
    partnerName: "",
  };
  const [values, setValues] = useState(empty);
  const [recorded, setRecorded] = useState(false);
  const saving = useAdminSave<unknown>({
    url: `/api/admin/bookings/${encodeURIComponent(bookingId)}/release-change`,
    method: "POST",
    fields: FIELDS,
    onSaved: () => {
      setValues(empty);
      setOpen(false);
      setRecorded(true);
      router.refresh();
    },
    refusal: (code) => {
      const field = FIELD_OF_CODE[code];
      if (field !== undefined) {
        return { field, message: t(`errors.${code}`) };
      }
      return code === "not_found"
        ? { field: "releaseId", message: t("errors.not_found") }
        : "failed";
    },
  });

  if (signers.length === 0) return null;
  if (!open) {
    return (
      <div className={styles.action}>
        <button
          type="button"
          className={formStyles.secondary}
          onClick={() => {
            setRecorded(false);
            setOpen(true);
          }}
        >
          {t("open")}
        </button>
        {recorded ? (
          <MessageBand tone="success">{t("recorded")}</MessageBand>
        ) : null}
      </div>
    );
  }

  const refused = FIELDS.some((f) => saving.fieldErrors[f] !== undefined);
  const set = (patch: Partial<typeof values>) =>
    setValues((v) => ({ ...v, ...patch }));
  const partnerSharing: PartnerSharing = values.share
    ? { share: true, partnerName: values.partnerName }
    : { share: false };

  return (
    <section className={styles.changeForm}>
      <h2 className={styles.sectionTitle}>{t("title")}</h2>
      <p className={styles.muted}>{t("lead")}</p>
      <form
        className={styles.changeFields}
        aria-label={t("title")}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (saving.saving) return;
          void saving.save({
            releaseId: values.releaseId,
            choice: values.choice === "" ? undefined : values.choice,
            partnerSharing,
            receivedOn: values.receivedOn,
          });
        }}
      >
        <div className={styles.changeRow}>
          <AdminField
            field="releaseId"
            label={t("signer")}
            error={saving.fieldErrors.releaseId}
          >
            {(control) => (
              <select
                {...control}
                value={values.releaseId}
                onChange={(event) => set({ releaseId: event.target.value })}
              >
                {signers.map((signer) => (
                  <option key={signer.releaseId} value={signer.releaseId}>
                    {signer.name}
                  </option>
                ))}
              </select>
            )}
          </AdminField>
          <AdminField
            field="choice"
            label={t("choice")}
            error={saving.fieldErrors.choice}
          >
            {(control) => (
              <select
                {...control}
                required
                value={values.choice}
                onChange={(event) => set({ choice: event.target.value })}
              >
                <option value="">{t("choose")}</option>
                {CHOICES.map((choice) => (
                  <option key={choice} value={choice}>
                    {tb(`choice.${choice}`)}
                  </option>
                ))}
              </select>
            )}
          </AdminField>
          <AdminField
            field="receivedOn"
            label={t("receivedOn")}
            error={saving.fieldErrors.receivedOn}
          >
            {(control) => (
              <input
                {...control}
                type="date"
                required
                value={values.receivedOn}
                onChange={(event) => set({ receivedOn: event.target.value })}
              />
            )}
          </AdminField>
        </div>
        <label className={formStyles.choice}>
          <input
            type="checkbox"
            checked={values.share}
            onChange={(event) => set({ share: event.target.checked })}
          />
          {t("share")}
        </label>
        {values.share ? (
          <AdminTextInput
            field="partnerName"
            label={t("partnerName")}
            error={saving.fieldErrors.partnerName}
            value={values.partnerName}
            onChange={(partnerName) => set({ partnerName })}
          />
        ) : null}
        <div className={styles.changeFooter}>
          <button
            type="submit"
            className={formStyles.primary}
            disabled={saving.saving}
          >
            {saving.saving ? t("recording") : t("record")}
          </button>
          <span className={styles.muted}>{t("notSaved")}</span>
          <button
            type="button"
            className={styles.cancel}
            onClick={() => {
              setValues(empty);
              setOpen(false);
            }}
          >
            {t("cancel")}
          </button>
        </div>
        {refused ? (
          <MessageBand tone="error">{t("refused")}</MessageBand>
        ) : null}
        {saving.state === "failed" ? (
          <MessageBand tone="error">{t("failed")}</MessageBand>
        ) : null}
      </form>
    </section>
  );
}
