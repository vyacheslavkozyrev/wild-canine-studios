"use client";

import { SESSION_REQUEST_LIMITS } from "@wcs/core";
import { useTranslations } from "next-intl";
import bookingStyles from "./booking-form.module.css";
import { errorProps, FieldError, type FieldErrors } from "./field-error";
import type { BookingFormState } from "./form-types";
import styles from "./release-section.module.css";

// The people of the release (F-15 AC-010, AC-013; screens 01 to 04): the box
// "A child is in the photos" with one to five first names, and the other
// adults (name and email, none to five) who each sign their own release.

export function ReleasePeople({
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
  const maxChildren = SESSION_REQUEST_LIMITS.childrenFirstNames;
  const maxAdults = SESSION_REQUEST_LIMITS.otherAdults;
  const mark = <span aria-hidden="true">{tForm("requiredMark")}</span>;

  return (
    <>
      <label className={bookingStyles.consent}>
        <input
          type="checkbox"
          name="childPresent"
          checked={state.childPresent}
          className={bookingStyles.checkbox}
          onChange={(event) => onChange({ childPresent: event.target.checked })}
        />
        <span>{t("childLabel")}</span>
      </label>
      {state.childPresent ? (
        <div className={`${bookingStyles.group} ${styles.people}`}>
          <FieldError errors={errors} name="childrenFirstNames" />
          {state.children.map((child, index) => (
            <div key={child.id} className={styles.person}>
              <label className={bookingStyles.field}>
                <span className={bookingStyles.label}>
                  {t("childNameLabel", { n: index + 1 })} {mark}
                </span>
                <input
                  type="text"
                  name={`child${child.id}`}
                  value={child.name}
                  maxLength={SESSION_REQUEST_LIMITS.childFirstName}
                  required
                  {...errorProps(errors, `childrenFirstNames.${index}`)}
                  className={bookingStyles.input}
                  onChange={(event) =>
                    onChange({
                      children: state.children.map((c) =>
                        c.id === child.id
                          ? { ...c, name: event.target.value }
                          : c,
                      ),
                    })
                  }
                />
                <FieldError
                  errors={errors}
                  name={`childrenFirstNames.${index}`}
                />
              </label>
              {state.children.length > 1 ? (
                <button
                  type="button"
                  className={bookingStyles.linkButton}
                  aria-label={t("removeChildLabel", { n: index + 1 })}
                  onClick={() =>
                    onChange({
                      children: state.children.filter((c) => c.id !== child.id),
                    })
                  }
                >
                  {t("removeChild")}
                </button>
              ) : null}
            </div>
          ))}
          {state.children.length < maxChildren ? (
            <button
              type="button"
              className={bookingStyles.addButton}
              onClick={() =>
                onChange({
                  children: [
                    ...state.children,
                    { id: state.nextChildId, name: "" },
                  ],
                  nextChildId: state.nextChildId + 1,
                })
              }
            >
              {t("addChild", {
                count: state.children.length,
                max: maxChildren,
              })}
            </button>
          ) : null}
        </div>
      ) : null}

      <fieldset className={`${bookingStyles.group} ${styles.people}`}>
        <legend className={bookingStyles.legend}>{t("adultsTitle")}</legend>
        <p className={styles.text}>{t("adultsHint", { max: maxAdults })}</p>
        {state.adults.map((adult, index) => (
          <div
            key={adult.id}
            className={`${styles.person} ${styles.personWide}`}
          >
            <label className={bookingStyles.field}>
              <span className={bookingStyles.label}>
                {t("adultNameLabel", { n: index + 1 })} {mark}
              </span>
              <input
                type="text"
                name={`adultName${adult.id}`}
                value={adult.name}
                maxLength={SESSION_REQUEST_LIMITS.name}
                required
                {...errorProps(errors, `otherAdults.${index}.name`)}
                className={bookingStyles.input}
                onChange={(event) =>
                  onChange({
                    adults: state.adults.map((a) =>
                      a.id === adult.id
                        ? { ...a, name: event.target.value }
                        : a,
                    ),
                  })
                }
              />
              <FieldError errors={errors} name={`otherAdults.${index}.name`} />
            </label>
            <label className={bookingStyles.field}>
              <span className={bookingStyles.label}>
                {t("adultEmailLabel", { n: index + 1 })} {mark}
              </span>
              <input
                type="email"
                name={`adultEmail${adult.id}`}
                value={adult.email}
                maxLength={SESSION_REQUEST_LIMITS.email}
                required
                {...errorProps(errors, `otherAdults.${index}.email`)}
                className={bookingStyles.input}
                onChange={(event) =>
                  onChange({
                    adults: state.adults.map((a) =>
                      a.id === adult.id
                        ? { ...a, email: event.target.value }
                        : a,
                    ),
                  })
                }
              />
              <FieldError errors={errors} name={`otherAdults.${index}.email`} />
            </label>
            <button
              type="button"
              className={bookingStyles.linkButton}
              aria-label={t("removeAdultLabel", { n: index + 1 })}
              onClick={() =>
                onChange({
                  adults: state.adults.filter((a) => a.id !== adult.id),
                })
              }
            >
              {t("removeAdult")}
            </button>
          </div>
        ))}
        {state.adults.length < maxAdults ? (
          <button
            type="button"
            className={bookingStyles.addButton}
            onClick={() =>
              onChange({
                adults: [
                  ...state.adults,
                  { id: state.nextAdultId, name: "", email: "" },
                ],
                nextAdultId: state.nextAdultId + 1,
              })
            }
          >
            {t("addAdult", { count: state.adults.length, max: maxAdults })}
          </button>
        ) : null}
      </fieldset>
    </>
  );
}
