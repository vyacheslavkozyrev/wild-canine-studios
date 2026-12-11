"use client";

import { RELEASE_CHOICES, type ReleaseChoice } from "@wcs/core";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Link } from "../../i18n/navigation";
import bookingStyles from "./booking-form.module.css";
import { errorProps, FieldError, type FieldErrors } from "./field-error";
import type { BookingFormState, FormText, FormTexts } from "./form-types";
import { ReleasePeople } from "./release-people";
import { ReleaseSignature } from "./release-signature";
import { ReleaseTextDialog } from "./release-text-dialog";
import styles from "./release-section.module.css";

// The "Rules and photo release" section of the booking form (F-15 AC-001,
// AC-002, AC-003, AC-005, AC-006, AC-007, AC-043; screens 01, 02, 06, 08): the
// published rules with their full text and the links to the booking policies
// and the liability text, the rules box, the four release choices with nothing
// chosen, the full release text and the optional partner box with its name.
// The people and the signature follow (`ReleasePeople`, `ReleaseSignature`).
// The texts are the ones the request will name by version. When they cannot
// be read the section shows an error with "Try again" (the form disables Send).

type Opened = "rules" | "release" | null;

export function ReleaseSection({
  texts,
  language,
  state,
  errors,
  textsChanged,
  onChange,
}: {
  texts: FormTexts | null;
  language: "en" | "es";
  state: BookingFormState;
  errors: FieldErrors;
  /** The last send named texts that are no longer the published ones (AC-004). */
  textsChanged: boolean;
  onChange: (patch: Partial<BookingFormState>) => void;
}) {
  const t = useTranslations("Booking.release");
  const tForm = useTranslations("Booking");
  const router = useRouter();
  const [opened, setOpened] = useState<Opened>(null);
  const opener = useRef<HTMLElement | null>(null);

  if (texts === null) {
    return (
      <section className={styles.section} aria-labelledby="release-heading">
        <h2 id="release-heading" className={styles.heading}>
          {t("heading")}
        </h2>
        <div role="alert" className={styles.unavailable}>
          <p className={styles.unavailableText}>
            <span aria-hidden="true">⚠ </span>
            {t("unavailable")}
          </p>
          <button
            type="button"
            className={styles.retry}
            onClick={() => router.refresh()}
          >
            {t("retry")}
          </button>
        </div>
      </section>
    );
  }

  const open = (which: Exclude<Opened, null>) => (element: HTMLElement) => {
    opener.current = element;
    setOpened(which);
  };
  const close = () => {
    setOpened(null);
    opener.current?.focus();
  };
  const shown: FormText | undefined =
    opened === null ? undefined : texts[opened];

  return (
    <section className={styles.section} aria-labelledby="release-heading">
      {textsChanged ? (
        <p role="alert" className={bookingStyles.banner}>
          <span aria-hidden="true">⚠ </span>
          {t("textsChanged")}
        </p>
      ) : null}
      <h2 id="release-heading" className={styles.heading}>
        {t("heading")}
      </h2>
      <p className={styles.intro}>{t("intro")}</p>

      <div className={styles.block}>
        <h3 className={styles.blockTitle}>{t("rulesTitle")}</h3>
        <p className={styles.text}>{t("rulesSummary")}</p>
        <button
          type="button"
          className={styles.textLink}
          onClick={(event) => open("rules")(event.currentTarget)}
        >
          {t("readRules")} {t("versionTag", { version: texts.rules.version })}
        </button>
        <p className={styles.text}>
          {t.rich("policyLinks", {
            booking: (chunks) => (
              <Link href="/policies/booking" className={styles.link}>
                {chunks}
              </Link>
            ),
            liability: (chunks) => (
              <Link href="/policies/liability" className={styles.link}>
                {chunks}
              </Link>
            ),
          })}
        </p>
      </div>
      <label className={bookingStyles.consent}>
        <input
          type="checkbox"
          name="rulesAccepted"
          checked={state.rulesAccepted}
          required
          {...errorProps(errors, "rulesAccepted")}
          className={bookingStyles.checkbox}
          onChange={(event) =>
            onChange({ rulesAccepted: event.target.checked })
          }
        />
        <span>
          {t("rulesAccept")}{" "}
          <span aria-hidden="true">{tForm("requiredMark")}</span>
        </span>
      </label>
      <FieldError errors={errors} name="rulesAccepted" />

      <fieldset className={bookingStyles.group}>
        <legend className={bookingStyles.legend}>
          {t("choiceLegend")}{" "}
          <span aria-hidden="true">{tForm("requiredMark")}</span>
        </legend>
        <FieldError errors={errors} name="release.choice" />
        <div className={styles.choices}>
          {RELEASE_CHOICES.map((choice: ReleaseChoice) => (
            <label key={choice} className={styles.choice}>
              <input
                type="radio"
                name="releaseChoice"
                value={choice}
                checked={state.releaseChoice === choice}
                required
                {...errorProps(errors, "release.choice")}
                className={bookingStyles.radio}
                onChange={() => onChange({ releaseChoice: choice })}
              />
              <span className={styles.choiceText}>
                <span className={styles.choiceTitle}>
                  {t(`choices.${choice}.title`)}
                </span>
                <span className={styles.choiceDescription}>
                  {t(`choices.${choice}.description`)}
                </span>
              </span>
            </label>
          ))}
        </div>
        <button
          type="button"
          className={styles.textLink}
          onClick={(event) => open("release")(event.currentTarget)}
        >
          {t("readRelease")}{" "}
          {t("versionTag", { version: texts.release.version })}
        </button>
      </fieldset>

      <label className={bookingStyles.consent}>
        <input
          type="checkbox"
          name="partnerShare"
          checked={state.partnerShare}
          className={bookingStyles.checkbox}
          onChange={(event) =>
            onChange({
              partnerShare: event.target.checked,
              ...(!event.target.checked && { partnerName: "" }),
            })
          }
        />
        <span>{t("partnerLabel")}</span>
      </label>
      {state.partnerShare ? (
        <label className={bookingStyles.field}>
          <span className={bookingStyles.label}>
            {t("partnerNameLabel")}{" "}
            <span aria-hidden="true">{tForm("requiredMark")}</span>
          </span>
          <input
            type="text"
            name="partnerName"
            value={state.partnerName}
            maxLength={200}
            required
            {...errorProps(errors, "release.partnerSharing.partnerName")}
            className={bookingStyles.input}
            onChange={(event) => onChange({ partnerName: event.target.value })}
          />
          <FieldError
            errors={errors}
            name="release.partnerSharing.partnerName"
          />
        </label>
      ) : null}

      <ReleasePeople state={state} errors={errors} onChange={onChange} />
      <ReleaseSignature state={state} errors={errors} onChange={onChange} />

      {shown !== undefined ? (
        <ReleaseTextDialog
          title={shown.title[language]}
          version={shown.version}
          body={shown.body[language]}
          onClose={close}
        />
      ) : null}
    </section>
  );
}
