"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { Link } from "../../i18n/navigation";
import styles from "./booking-form.module.css";
import {
  slotKey,
  type BookingFormState,
  type FormService,
  type FormSlot,
} from "./form-types";

// The receipt that takes the place of the form once the request is stored
// (F-14 AC-024, screen 10): the service, the time asked for, the pets, the
// location, the email the receipt went to and the next steps. The deposit
// amount is not stated here: it is the studio's to name when it replies.

export function Receipt({
  state,
  service,
  serviceName,
  slots,
}: {
  state: BookingFormState;
  service: FormService | undefined;
  serviceName: string;
  slots: readonly FormSlot[];
}) {
  const t = useTranslations("Booking");
  const format = useFormatter();
  const heading = useRef<HTMLHeadingElement>(null);
  // The form is gone: put the reader at the confirmation.
  useEffect(() => heading.current?.focus(), []);

  const day = (date: string) => {
    const [year = 0, month = 1, d = 1] = date.split("-").map(Number);
    return new Date(Date.UTC(year, month - 1, d));
  };
  const dateText = (date: string, year: boolean) =>
    format.dateTime(day(date), {
      weekday: "short",
      month: "short",
      day: "numeric",
      ...(year && { year: "numeric" }),
      timeZone: "UTC",
    });
  const time = (value: string) => {
    const [hours = 0, minutes = 0] = value.split(":").map(Number);
    return format.dateTime(new Date(Date.UTC(1970, 0, 1, hours, minutes)), {
      hour: "numeric",
      minute: "2-digit",
      timeZone: "UTC",
    });
  };
  const slot =
    service?.kind === "holiday"
      ? slots.find((s) => slotKey(s) === state.slotKey)
      : undefined;
  const when =
    slot !== undefined
      ? [
          t("slotWhen", {
            date: dateText(slot.date, false),
            start: time(slot.startTime),
            end: time(slot.endTime),
          }),
        ]
      : state.choices.map((choice) =>
          t("receiptChoice", {
            date: dateText(choice.date, true),
            band: choice.band === "" ? "" : t(`band.${choice.band}`),
          }),
        );
  const adults = state.adults.filter((adult) => adult.name.trim() !== "");
  const release = [
    ...(state.releaseChoice === ""
      ? []
      : [t(`release.choices.${state.releaseChoice}.title`)]),
    ...(state.partnerShare && state.partnerName.trim() !== ""
      ? [t("receiptPartner", { name: state.partnerName.trim() })]
      : []),
    ...(state.childPresent ? [t("receiptParent")] : []),
  ];
  const rows: [string, string[]][] = [
    [t("receiptService"), [serviceName]],
    [t(slot !== undefined ? "receiptSlot" : "receiptChoices"), when],
    [t("receiptPets"), [state.pets.map((pet) => pet.name).join(", ")]],
    [t("receiptLocation"), [state.location]],
    ...(release.length > 0
      ? [[t("receiptRelease"), release] as [string, string[]]]
      : []),
    ...(adults.length > 0
      ? [
          [
            t("receiptAdults"),
            [
              t("receiptAdultsLine", {
                names: adults.map((adult) => adult.name.trim()).join(", "),
              }),
            ],
          ] as [string, string[]],
        ]
      : []),
  ];
  return (
    <section className={styles.receipt} aria-labelledby="receipt-title">
      <h2
        id="receipt-title"
        ref={heading}
        tabIndex={-1}
        className={styles.receiptTitle}
      >
        {t("receiptThanks")}
      </h2>
      <p role="status" className={styles.receiptBanner}>
        <span aria-hidden="true">✓ </span>
        {t("receiptSent", { email: state.email })}{" "}
        {state.releaseChoice !== "" && t("receiptCopy")}
      </p>
      <h3 className={styles.receiptHead}>{t("receiptTitle")}</h3>
      <dl className={styles.receiptList}>
        {rows.map(([term, values]) => (
          <div key={term} className={styles.receiptRow}>
            <dt className={styles.receiptTerm}>{term}</dt>
            <dd className={styles.receiptValue}>
              {values.map((value) => (
                <span key={value} className={styles.receiptLine}>
                  {value}
                </span>
              ))}
            </dd>
          </div>
        ))}
      </dl>
      {adults.length > 0 && (
        <p className={styles.receiptWarning}>
          <span aria-hidden="true">⚠ </span>
          {t("receiptAdultsWarning")}
        </p>
      )}
      <h3 className={styles.receiptHead}>{t("receiptNextTitle")}</h3>
      <p className={styles.receiptNext}>{t("receiptNext")}</p>
      <Link href="/" className={styles.receiptHome}>
        {t("receiptHome")}
      </Link>
    </section>
  );
}
