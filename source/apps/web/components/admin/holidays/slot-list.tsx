import type { HolidayDateDocument } from "@wcs/core";
import { useTranslations } from "next-intl";
import { addMinutesToTime, formatSlotTime } from "../../../site/format";
import styles from "./holidays.module.css";

// The slots of a holiday date in time order (F-12 AC-008, screens 06 and 07):
// each with its time range and its state in words, never by colour alone.

export function SlotList({ date }: { date: HolidayDateDocument }) {
  const t = useTranslations("Admin.Holidays.slots");
  const slots = [...date.slots].sort((a, b) =>
    a.startTime.localeCompare(b.startTime),
  );
  return (
    <section className={styles.slots} aria-labelledby="holiday-slots-title">
      <h2 className={styles.slotsTitle} id="holiday-slots-title">
        {t("title")}
      </h2>
      <ul className={styles.slotList}>
        {slots.map((slot) => (
          <li key={slot.startTime} className={styles.slot}>
            <span className={styles.slotTime}>
              {`${formatSlotTime(slot.startTime)} – ${formatSlotTime(
                addMinutesToTime(slot.startTime, date.slotMinutes),
              )}`}
            </span>
            <span
              className={`${styles.slotState} ${styles[`slot_${slot.status}`]}`}
            >
              {t(`status.${slot.status}`)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
