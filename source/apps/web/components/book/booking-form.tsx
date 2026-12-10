"use client";

import { SESSION_REQUEST_LIMITS } from "@wcs/core";
import { hasLocale, useLocale, useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { routing } from "../../i18n/routing";
import { formatUsd } from "../../site/format";
import styles from "./booking-form.module.css";
import { DateChoices, HolidaySlots } from "./choices";
import { Details } from "./details";
import type { BookingFormState, FormData } from "./form-types";
import { Pets } from "./pets";
import { ReferralField } from "./referral-field";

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
    location: "",
    name: "",
    email: "",
    phone: "",
    pets: [{ id: 1, name: "", breed: "", age: "" }],
    nextPetId: 2,
    concerns: "",
    referralCode: "",
    referralStatus: "idle",
    notes: "",
    adult: false,
  });
  const change = (patch: Partial<BookingFormState>) =>
    setState((current) => ({ ...current, ...patch }));
  const service = data.services.find((s) => s.id === state.serviceId);
  const noSlots = service?.kind === "holiday" && data.holidaySlots.length === 0;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
  }

  return (
    <div className={styles.layout}>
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
        <Details
          state={state}
          serviceArea={data.serviceArea[language]}
          onChange={change}
        />
        <Pets pets={state.pets} nextPetId={state.nextPetId} onChange={change} />
        <label className={styles.field}>
          <span className={styles.label}>{t("concernsLabel")}</span>
          <textarea
            name="concerns"
            rows={3}
            maxLength={SESSION_REQUEST_LIMITS.longText}
            placeholder={t("concernsPlaceholder")}
            value={state.concerns}
            className={styles.textarea}
            onChange={(event) => change({ concerns: event.target.value })}
          />
        </label>
        <ReferralField
          code={state.referralCode}
          status={state.referralStatus}
          percent={data.discountPercent}
          onChange={change}
        />
        <label className={styles.field}>
          <span className={styles.label}>{t("notesLabel")}</span>
          <textarea
            name="notes"
            rows={3}
            maxLength={SESSION_REQUEST_LIMITS.longText}
            placeholder={t("notesPlaceholder")}
            value={state.notes}
            className={styles.textarea}
            onChange={(event) => change({ notes: event.target.value })}
          />
        </label>
        <label className={styles.consent}>
          <input
            type="checkbox"
            name="adult"
            checked={state.adult}
            required
            className={styles.checkbox}
            onChange={(event) => change({ adult: event.target.checked })}
          />
          <span>
            {t("adultLabel")}{" "}
            <span aria-hidden="true">{t("requiredMark")}</span>
          </span>
        </label>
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
      <aside className={styles.side}>
        <h2 className={styles.sideTitle}>{t("serviceAreaTitle")}</h2>
        <p className={styles.sideText}>{data.serviceArea[language]}</p>
      </aside>
    </div>
  );
}
