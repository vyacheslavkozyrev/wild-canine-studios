"use client";

import { hasLocale, useLocale, useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { routing } from "../../i18n/routing";
import { formatUsd } from "../../site/format";
import styles from "./booking-form.module.css";
import { DateChoices, HolidaySlots } from "./choices";
import type { BookingFormState, FormData } from "./form-types";

// The booking form's entry point (F-14 AC-002, AC-003, AC-010): the service
// choice from the active services in the database, in their order and the
// page's language, with `initialServiceId` chosen when it is one of them, and
// below it the time part of the service chosen (date choices, or the free
// holiday slots). All that is entered lives in one state object, so changing
// the service keeps every field; the later parts of the form add their fields
// to it and send it from `submit`.
export function BookingForm({
  data,
  initialServiceId,
}: {
  data: FormData;
  initialServiceId?: string;
}) {
  const t = useTranslations("Booking");
  const locale = useLocale();
  const language = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;
  const [state, setState] = useState<BookingFormState>({
    serviceId: initialServiceId ?? "",
    choices: [{ id: 1, date: "", band: "" }],
    nextChoiceId: 2,
    slotKey: "",
  });
  const change = (patch: Partial<BookingFormState>) =>
    setState((current) => ({ ...current, ...patch }));
  const service = data.services.find((s) => s.id === state.serviceId);
  const noSlots = service?.kind === "holiday" && data.holidaySlots.length === 0;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <fieldset className={styles.group}>
        <legend className={styles.legend}>
          {t("serviceLegend")}{" "}
          <span aria-hidden="true">{t("requiredMark")}</span>
        </legend>
        <div className={styles.cards}>
          {data.services.map((option) => (
            <label key={option.id} className={styles.card}>
              <input
                type="radio"
                name="service"
                value={option.id}
                checked={option.id === state.serviceId}
                required
                className={styles.radio}
                onChange={() => change({ serviceId: option.id })}
              />
              {t("serviceOption", {
                name: option.name[language],
                price: formatUsd(option.priceCents),
              })}
            </label>
          ))}
        </div>
      </fieldset>
      {service?.kind === "holiday" ? (
        <HolidaySlots
          slots={data.holidaySlots}
          slotKey={state.slotKey}
          onChange={change}
        />
      ) : service !== undefined ? (
        <DateChoices
          choices={state.choices}
          nextChoiceId={state.nextChoiceId}
          onChange={change}
        />
      ) : null}
      <div className={styles.actions}>
        <button
          type="submit"
          className={styles.send}
          disabled={noSlots}
          aria-describedby={noSlots ? "send-reason" : undefined}
        >
          {t("send")}
        </button>
        {noSlots ? (
          <p id="send-reason" className={styles.reason}>
            {t("sendDisabledNoSlots")}
          </p>
        ) : null}
      </div>
    </form>
  );
}
