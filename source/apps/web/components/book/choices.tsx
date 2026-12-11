"use client";

import { TIME_BANDS, type TimeBand } from "@wcs/core";
import { useFormatter, useTranslations } from "next-intl";
import styles from "./booking-form.module.css";
import { errorProps, FieldError, type FieldErrors } from "./field-error";
import {
  slotKey,
  type BookingFormState,
  type DateChoice,
  type FormSlot,
} from "./form-types";

// The time part of the booking form (F-14 AC-005, AC-007, AC-008, AC-010,
// screens 01, 03, 04, 06): one to three date and time-of-day choices for a
// service that takes any date, and the free holiday slots, of which exactly
// one is taken, for the Holiday mini.

export const MAX_CHOICES = 3;

type Change = (patch: Partial<BookingFormState>) => void;

export function DateChoices({
  choices,
  nextChoiceId,
  errors,
  onChange,
}: {
  choices: readonly DateChoice[];
  nextChoiceId: number;
  errors: FieldErrors;
  onChange: Change;
}) {
  const t = useTranslations("Booking");
  const replace = (id: number, patch: Partial<DateChoice>) =>
    onChange({
      choices: choices.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    });
  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>{t("datesLegend")}</legend>
      <p className={styles.hint}>{t("datesHint")}</p>
      <FieldError errors={errors} name="preferredChoices" />
      <div className={styles.choices}>
        {choices.map((choice, index) => (
          <div key={choice.id} className={styles.choice}>
            <div className={styles.choiceHead}>
              <span className={styles.choiceNumber}>
                {t("choiceNumber", { n: index + 1 })}
              </span>
              {choices.length > 1 ? (
                <button
                  type="button"
                  className={styles.linkButton}
                  aria-label={t("removeChoiceLabel", { n: index + 1 })}
                  onClick={() =>
                    onChange({
                      choices: choices.filter((c) => c.id !== choice.id),
                    })
                  }
                >
                  {t("removeChoice")}
                </button>
              ) : null}
            </div>
            <label className={styles.field}>
              <span className={styles.label}>
                {t("dateLabel")}{" "}
                <span aria-hidden="true">{t("requiredMark")}</span>
              </span>
              <input
                type="date"
                name={`choiceDate${choice.id}`}
                value={choice.date}
                required
                {...errorProps(errors, `preferredChoices.${index}.date`)}
                className={styles.input}
                onChange={(event) =>
                  replace(choice.id, { date: event.target.value })
                }
              />
              <FieldError
                errors={errors}
                name={`preferredChoices.${index}.date`}
              />
            </label>
            <fieldset className={styles.bandGroup}>
              <legend className={styles.label}>
                {t("bandLegend")}{" "}
                <span aria-hidden="true">{t("requiredMark")}</span>
              </legend>
              <div className={styles.bands}>
                {TIME_BANDS.map((band: TimeBand) => (
                  <label key={band} className={styles.band}>
                    <input
                      type="radio"
                      name={`choiceBand${choice.id}`}
                      value={band}
                      checked={choice.band === band}
                      required
                      className={styles.bandInput}
                      onChange={() => replace(choice.id, { band })}
                    />
                    <span className={styles.bandText}>{t(`band.${band}`)}</span>
                  </label>
                ))}
              </div>
              <FieldError
                errors={errors}
                name={`preferredChoices.${index}.band`}
              />
            </fieldset>
          </div>
        ))}
      </div>
      {choices.length < MAX_CHOICES ? (
        <button
          type="button"
          className={styles.addButton}
          onClick={() =>
            onChange({
              choices: [...choices, { id: nextChoiceId, date: "", band: "" }],
              nextChoiceId: nextChoiceId + 1,
            })
          }
        >
          {t("addChoice")}
        </button>
      ) : null}
    </fieldset>
  );
}

export function HolidaySlots({
  slots,
  slotKey: chosen,
  errors,
  onChange,
}: {
  slots: readonly FormSlot[];
  slotKey: string;
  errors: FieldErrors;
  onChange: Change;
}) {
  const t = useTranslations("Booking");
  const format = useFormatter();
  const day = (date: string) => {
    const [year = 0, month = 1, d = 1] = date.split("-").map(Number);
    return new Date(Date.UTC(year, month - 1, d));
  };
  const time = (value: string) => {
    const [hours = 0, minutes = 0] = value.split(":").map(Number);
    return format.dateTime(new Date(Date.UTC(1970, 0, 1, hours, minutes)), {
      hour: "numeric",
      minute: "2-digit",
      timeZone: "UTC",
    });
  };
  const short = (
    date: string,
    options: { weekday?: "short"; month: "short"; day: "numeric" },
  ) => format.dateTime(day(date), { ...options, timeZone: "UTC" });
  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>
        {t("slotsLegend")} <span aria-hidden="true">{t("requiredMark")}</span>
      </legend>
      <FieldError errors={errors} name="holidaySlot" />
      {slots.length === 0 ? (
        <p className={styles.none} role="status">
          {t("slotsNone")}
        </p>
      ) : (
        <div className={styles.cards}>
          {slots.map((slot) => (
            <label key={slotKey(slot)} className={styles.card}>
              <input
                type="radio"
                name="slot"
                value={slotKey(slot)}
                checked={chosen === slotKey(slot)}
                required
                {...errorProps(errors, "holidaySlot")}
                className={styles.radio}
                onChange={() => onChange({ slotKey: slotKey(slot) })}
              />
              <span className={styles.slotText}>
                <span>
                  {t("slotWhen", {
                    date: short(slot.date, {
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                    }),
                    start: time(slot.startTime),
                    end: time(slot.endTime),
                  })}
                </span>
                <span className={styles.slotDelivery}>
                  {t("slotDelivery", {
                    date: short(slot.deliveryDate, {
                      month: "short",
                      day: "numeric",
                    }),
                  })}
                </span>
              </span>
            </label>
          ))}
        </div>
      )}
    </fieldset>
  );
}
