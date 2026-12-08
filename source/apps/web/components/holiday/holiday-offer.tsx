import type { PublicHolidayOffer } from "@wcs/server";
import { useFormatter, useTranslations } from "next-intl";
import { Link } from "../../i18n/navigation";
import { bookPage } from "../../site/pages";
import styles from "./holiday-offer.module.css";

// The holiday band of the home and services pages (F-12 AC-020, AC-021,
// screens 10–12): the heading, every offered date with its windows, the
// latest delivery date and "Book a holiday mini" to the booking page of the
// same language. The dates and times are formatted for the page's language;
// a calendar day is read as given, never moved by a time zone.
export function HolidayOffer({ offer }: { offer: PublicHolidayOffer }) {
  const t = useTranslations("HolidayOffer");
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
  return (
    <section className={styles.band} aria-labelledby="holiday-offer-heading">
      <div>
        <h2 id="holiday-offer-heading" className={styles.heading}>
          {t("heading")}
        </h2>
        <ul className={styles.dates} aria-label={t("datesLabel")}>
          {offer.dates.map((d) => (
            <li key={d.id}>
              <span className={styles.date}>
                {format.dateTime(day(d.date), {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                  timeZone: "UTC",
                })}
              </span>
              <span className={styles.windows}>
                {d.windows
                  .map((w) =>
                    t("windowRange", {
                      start: time(w.startTime),
                      end: time(w.endTime),
                    }),
                  )
                  .join(", ")}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className={styles.action}>
        <p className={styles.delivery}>
          {t("delivery", {
            date: format.dateTime(day(offer.deliveryDate), {
              month: "long",
              day: "numeric",
              timeZone: "UTC",
            }),
          })}
        </p>
        <Link href={bookPage.path} className={styles.button}>
          {t("book")}
        </Link>
      </div>
    </section>
  );
}
