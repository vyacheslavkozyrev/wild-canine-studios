"use client";

import { useTranslations } from "next-intl";
import { useRef } from "react";
import styles from "./booking-form.module.css";
import { errorId, FieldError, type FieldErrors } from "./field-error";
import type { BookingFormState, ReferralStatus } from "./form-types";

// The optional referral code (F-14 AC-016, AC-018, AC-019, screens 02 and 05):
// checked through `POST /api/book/referral-code` when the visitor leaves the
// field. It shows the discount percent or "not valid", never who the code
// belongs to; an empty field is valid and is not checked. A check that cannot
// be made leaves the code unchecked: the server checks it again on sending.

// A browser form reaches its route through an address constant, as the admin
// forms do (`useAdminSave`); `local/no-own-api` is for pages, which call the
// read functions directly.
const CHECK_URL = "/api/book/referral-code";

export function ReferralField({
  code,
  status,
  percent,
  errors,
  onChange,
}: {
  code: string;
  status: ReferralStatus;
  percent: number;
  errors: FieldErrors;
  onChange: (patch: Partial<BookingFormState>) => void;
}) {
  const t = useTranslations("Booking");
  // Only the latest check may set the result.
  const latest = useRef(0);

  async function check() {
    const value = code.trim();
    if (value === "") {
      onChange({ referralStatus: "idle" });
      return;
    }
    const run = ++latest.current;
    onChange({ referralStatus: "checking" });
    let result: ReferralStatus = "unchecked";
    try {
      const response = await fetch(CHECK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: value }),
      });
      if (response.ok) {
        const body: unknown = await response.json();
        const valid =
          typeof body === "object" &&
          body !== null &&
          "valid" in body &&
          body.valid === true;
        result = valid ? "valid" : "invalid";
      }
    } catch {
      result = "unchecked";
    }
    if (run === latest.current) onChange({ referralStatus: result });
  }

  const message =
    status === "valid"
      ? t("referralValid", { percent })
      : status === "invalid"
        ? t("referralInvalid")
        : status === "unchecked"
          ? t("referralUnchecked")
          : status === "checking"
            ? t("referralChecking")
            : "";
  return (
    <div className={styles.field}>
      <label htmlFor="referral-code" className={styles.label}>
        {t("referralLabel")}
      </label>
      <input
        id="referral-code"
        type="text"
        name="referralCode"
        autoComplete="off"
        autoCapitalize="characters"
        value={code}
        maxLength={100}
        aria-invalid={
          status === "invalid" || errors.referralCode !== undefined
            ? true
            : undefined
        }
        aria-describedby={
          [
            message !== "" ? "referral-status" : "",
            errors.referralCode !== undefined ? errorId("referralCode") : "",
          ]
            .filter((id) => id !== "")
            .join(" ") || undefined
        }
        className={styles.referralInput}
        onChange={(event) => {
          latest.current += 1;
          onChange({
            referralCode: event.target.value,
            referralStatus: "idle",
          });
        }}
        onBlur={() => void check()}
      />
      {message !== "" ? (
        <p
          id="referral-status"
          role="status"
          className={
            status === "valid"
              ? styles.referralOk
              : status === "invalid"
                ? styles.referralBad
                : styles.hint
          }
        >
          {message}
        </p>
      ) : null}
      <FieldError errors={errors} name="referralCode" />
    </div>
  );
}
