"use client";

import type { HolidayDateDocument } from "@wcs/core";
import { useTranslations } from "next-intl";
import { useRef } from "react";
import { addMinutesToTime, formatSlotTime } from "../../../site/format";
import { MessageBand } from "../form/message-band";
import { useAdminSave } from "../form/use-admin-save";
import styles from "./holidays.module.css";

// The slots of a holiday date in time order (F-12 AC-008, AC-016, AC-017;
// screens 06, 07 and 09): each with its time range and its state in words,
// never by colour alone. "Close" on a free slot and "Reopen" on a closed one,
// named with the slot's time; a held or booked slot has no button. The button
// stays the same element across the change, so focus stays on it.

export function SlotList({
  date,
  slotsUrl,
  onChanged,
}: {
  readonly date: HolidayDateDocument;
  /** The admin route that closes and reopens a slot of this date. */
  readonly slotsUrl: string;
  /** The stored date after a slot changed, and the message to show. */
  readonly onChanged: (
    document: HolidayDateDocument,
    message: "closed" | "reopened",
  ) => void;
}) {
  const t = useTranslations("Admin.Holidays.slots");
  // The change in flight, read when its answer arrives.
  const pending = useRef<boolean>(false);
  const saving = useAdminSave<HolidayDateDocument>({
    url: slotsUrl,
    fields: [],
    onSaved: (document) =>
      onChanged(document, pending.current ? "closed" : "reopened"),
  });
  // Any answer but success is "Couldn't save the slot", whatever the refusal;
  // the slot shows its stored state, which did not change.
  const failed = saving.state === "failed" || saving.state === "refused";
  const slots = [...date.slots].sort((a, b) =>
    a.startTime.localeCompare(b.startTime),
  );

  function press(startTime: string, closed: boolean) {
    if (saving.saving) return;
    pending.current = closed;
    void saving.save({ startTime, closed });
  }

  return (
    <section className={styles.slots} aria-labelledby="holiday-slots-title">
      <h2 className={styles.slotsTitle} id="holiday-slots-title">
        {t("title")}
      </h2>
      <div className={styles.slotHeader} aria-hidden="true">
        <span>{t("columns.slot")}</span>
        <span>{t("columns.state")}</span>
        <span className={styles.slotActionHead}>{t("columns.action")}</span>
      </div>
      <ul className={styles.slotList}>
        {slots.map((slot) => {
          const start = formatSlotTime(slot.startTime);
          const closed = slot.status === "closed";
          const changeable = slot.status === "free" || closed;
          return (
            <li key={slot.startTime} className={styles.slot}>
              <span className={styles.slotTime}>
                {`${start} – ${formatSlotTime(
                  addMinutesToTime(slot.startTime, date.slotMinutes),
                )}`}
              </span>
              <span
                className={`${styles.slotState} ${styles[`slot_${slot.status}`]}`}
              >
                {t(`status.${slot.status}`)}
              </span>
              {changeable ? (
                <button
                  type="button"
                  className={styles.slotButton}
                  aria-disabled={saving.saving}
                  aria-label={t(closed ? "reopenLabel" : "closeLabel", {
                    time: start,
                  })}
                  onClick={() => press(slot.startTime, !closed)}
                >
                  {t(closed ? "reopen" : "close")}
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
      {failed ? <MessageBand tone="error">{t("failed")}</MessageBand> : null}
    </section>
  );
}
