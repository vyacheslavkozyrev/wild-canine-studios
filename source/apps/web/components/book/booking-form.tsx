"use client";

import { SESSION_REQUEST_LIMITS } from "@wcs/core";
import { hasLocale, useLocale, useTranslations } from "next-intl";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { routing } from "../../i18n/routing";
import { formatUsd } from "../../site/format";
import styles from "./booking-form.module.css";
import { DateChoices, HolidaySlots } from "./choices";
import { Details } from "./details";
import { errorProps, FieldError } from "./field-error";
import type { BookingFormState, FormData } from "./form-types";
import { Pets } from "./pets";
import { Receipt } from "./receipt";
import { ReleaseSection } from "./release-section";
import { ReferralField } from "./referral-field";
import { HONEYPOT_FIELD, useSendRequest } from "./use-send-request";

// The booking form's entry point (F-14 AC-002, AC-003, AC-010): the service
// choice from the active services in the database, in their order and the
// page's language, with `initialServiceId` chosen when it is one of them, and
// below it the time part of the service chosen (date choices, or the free
// holiday slots). All that is entered lives in one state object, so changing
// the service keeps every field; the later parts of the form add their fields
// to it. `submit` sends it (`useSendRequest`, screens 05 to 09); a stored
// request replaces the form with the receipt (screen 10).
export function BookingForm({
  data,
  initialServiceId,
  email,
  intro,
}: {
  data: FormData;
  initialServiceId?: string;
  /** The studio email, for the rate-limit message; none when it cannot be read. */
  email?: string;
  /** The page's intro text; it gives way to the receipt (screen 10). */
  intro?: ReactNode;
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
    rulesAccepted: false,
    releaseChoice: "",
    partnerShare: false,
    partnerName: "",
    childPresent: false,
    children: [{ id: 1, name: "" }],
    nextChildId: 2,
    adults: [],
    nextAdultId: 1,
    signatureName: "",
    signatureConsent: false,
  });
  const change = (patch: Partial<BookingFormState>) =>
    setState((current) => ({ ...current, ...patch }));
  const service = data.services.find((s) => s.id === state.serviceId);
  const noSlots = service?.kind === "holiday" && data.holidaySlots.length === 0;
  const noTexts = data.texts === null;

  const form = useRef<HTMLFormElement>(null);
  const { status, errors, send } = useSendRequest({
    state,
    language,
    service,
    slots: data.holidaySlots,
    texts: data.texts,
    form,
    onSlotTaken: () => change({ slotKey: "" }),
    // The texts were replaced: nothing stays ticked or chosen, what was typed
    // stays (F-15 AC-004; screen 07).
    onTextsChanged: () =>
      change({
        rulesAccepted: false,
        releaseChoice: "",
        partnerShare: false,
        signatureConsent: false,
      }),
  });
  const sending = status === "sending";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send();
  }

  if (status === "sent") {
    return (
      <div className={styles.layout}>
        <Receipt
          state={state}
          service={service}
          serviceName={service?.name[language] ?? ""}
          slots={data.holidaySlots}
        />
        <aside className={styles.side}>
          <h2 className={styles.sideTitle}>{t("serviceAreaTitle")}</h2>
          <p className={styles.sideText}>{data.serviceArea[language]}</p>
        </aside>
      </div>
    );
  }

  return (
    <>
      {intro}
      <div className={styles.layout}>
        <form ref={form} className={styles.form} noValidate onSubmit={submit}>
          <fieldset className={styles.group}>
            <legend className={styles.legend}>
              {t("serviceLegend")}{" "}
              <span aria-hidden="true">{t("requiredMark")}</span>
            </legend>
            <FieldError errors={errors} name="serviceId" />
            <div className={styles.cards}>
              {data.services.map((option) => (
                <label key={option.id} className={styles.card}>
                  <input
                    type="radio"
                    name="service"
                    value={option.id}
                    checked={option.id === state.serviceId}
                    required
                    {...errorProps(errors, "serviceId")}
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
              errors={errors}
              onChange={change}
            />
          ) : service !== undefined ? (
            <DateChoices
              choices={state.choices}
              nextChoiceId={state.nextChoiceId}
              errors={errors}
              onChange={change}
            />
          ) : null}
          <Details
            state={state}
            serviceArea={data.serviceArea[language]}
            errors={errors}
            onChange={change}
          />
          <Pets
            pets={state.pets}
            nextPetId={state.nextPetId}
            errors={errors}
            onChange={change}
          />
          <label className={styles.field}>
            <span className={styles.label}>{t("concernsLabel")}</span>
            <textarea
              name="concerns"
              rows={3}
              maxLength={SESSION_REQUEST_LIMITS.longText}
              {...errorProps(errors, "concerns")}
              placeholder={t("concernsPlaceholder")}
              value={state.concerns}
              className={styles.textarea}
              onChange={(event) => change({ concerns: event.target.value })}
            />
            <FieldError errors={errors} name="concerns" />
          </label>
          <ReferralField
            code={state.referralCode}
            status={state.referralStatus}
            percent={data.discountPercent}
            errors={errors}
            onChange={change}
          />
          <label className={styles.field}>
            <span className={styles.label}>{t("notesLabel")}</span>
            <textarea
              name="notes"
              rows={3}
              maxLength={SESSION_REQUEST_LIMITS.longText}
              {...errorProps(errors, "notes")}
              placeholder={t("notesPlaceholder")}
              value={state.notes}
              className={styles.textarea}
              onChange={(event) => change({ notes: event.target.value })}
            />
            <FieldError errors={errors} name="notes" />
          </label>
          <ReleaseSection
            texts={data.texts}
            language={language}
            state={state}
            errors={errors}
            textsChanged={status === "texts_changed"}
            onChange={change}
          />
          <div className={styles.trap} aria-hidden="true" inert>
            <input
              type="text"
              name={HONEYPOT_FIELD}
              tabIndex={-1}
              autoComplete="off"
              defaultValue=""
            />
          </div>
          {status === "refused" ? (
            <p role="alert" className={styles.banner}>
              {t("errorSummary")}
            </p>
          ) : null}
          {status === "failed" ? (
            <div role="alert" className={styles.banner}>
              <p className={styles.bannerTitle}>{t("sendFailedTitle")}</p>
              <p className={styles.bannerText}>{t("sendFailedText")}</p>
            </div>
          ) : null}
          {status === "rate_limited" ? (
            <div role="alert" className={styles.banner}>
              <p className={styles.bannerTitle}>{t("rateLimitTitle")}</p>
              <p className={styles.bannerText}>
                {t("rateLimitText")}
                {email !== undefined ? (
                  <>
                    {" "}
                    {t.rich("rateLimitEmail", {
                      email,
                      link: (chunks) => (
                        <a href={`mailto:${email}`}>{chunks}</a>
                      ),
                    })}
                  </>
                ) : null}
              </p>
            </div>
          ) : null}
          <div className={styles.actions}>
            <button
              type="submit"
              className={styles.send}
              disabled={noSlots || noTexts || sending}
              aria-describedby={
                noSlots
                  ? "send-reason"
                  : noTexts
                    ? "send-reason-texts"
                    : undefined
              }
            >
              {sending ? t("sending") : t("send")}
            </button>
            {sending ? (
              <p role="status" className={styles.reason}>
                {t("sendingStatus")}
              </p>
            ) : null}
            {noTexts ? (
              <p id="send-reason-texts" className={styles.reason}>
                {t("release.sendDisabledNoTexts")}
              </p>
            ) : null}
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
          <h2 className={styles.sideTitle}>{t("release.afterTitle")}</h2>
          <p className={styles.sideText}>{t("release.afterText")}</p>
        </aside>
      </div>
    </>
  );
}
