"use client";

import { useTranslations } from "next-intl";
import bookingStyles from "./booking-form.module.css";
import { errorProps, FieldError, type FieldErrors } from "./field-error";
import type { BookingFormState } from "./form-types";

// The electronic signature (F-15 AC-009; screens 01 to 05): the full name typed
// and the consent box, which also confirms the signer is 18 or older. Neither
// is preticked or prefilled.

const SIGNATURE_NAME_MAX = 100;

export function ReleaseSignature({
  state,
  errors,
  onChange,
}: {
  state: BookingFormState;
  errors: FieldErrors;
  onChange: (patch: Partial<BookingFormState>) => void;
}) {
  const t = useTranslations("Booking.release");
  const tForm = useTranslations("Booking");
  const mark = <span aria-hidden="true">{tForm("requiredMark")}</span>;
  return (
    <>
      <label className={bookingStyles.field}>
        <span className={bookingStyles.label}>
          {t("signatureLabel")} {mark}
        </span>
        <input
          type="text"
          name="signatureName"
          value={state.signatureName}
          maxLength={SIGNATURE_NAME_MAX}
          required
          autoComplete="off"
          {...errorProps(errors, "signature.fullName")}
          className={bookingStyles.input}
          onChange={(event) => onChange({ signatureName: event.target.value })}
        />
        <FieldError errors={errors} name="signature.fullName" />
      </label>
      <label className={bookingStyles.consent}>
        <input
          type="checkbox"
          name="signatureConsent"
          checked={state.signatureConsent}
          required
          {...errorProps(errors, "signature.consent")}
          className={bookingStyles.checkbox}
          onChange={(event) =>
            onChange({ signatureConsent: event.target.checked })
          }
        />
        <span>
          {t("consentLabel")} {mark}
        </span>
      </label>
      <FieldError errors={errors} name="signature.consent" />
    </>
  );
}
