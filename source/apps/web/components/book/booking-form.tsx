import type { BookingFormData } from "@wcs/server";
import { hasLocale, useLocale, useTranslations } from "next-intl";
import { routing } from "../../i18n/routing";
import { formatUsd } from "../../site/format";
import styles from "./booking-form.module.css";

// The booking form's entry point (F-14 AC-002, AC-003): the service choice
// from the active services in the database, in their order and the page's
// language, with `initialServiceId` chosen when it is one of them. The rest of
// the form is added by the tasks that follow.
export function BookingForm({
  data,
  initialServiceId,
}: {
  data: BookingFormData;
  initialServiceId?: string;
}) {
  const t = useTranslations("Booking");
  const locale = useLocale();
  const language = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;
  return (
    <form className={styles.form}>
      <fieldset className={styles.group}>
        <legend className={styles.legend}>
          {t("serviceLegend")}{" "}
          <span aria-hidden="true">{t("requiredMark")}</span>
        </legend>
        <div className={styles.cards}>
          {data.services.map((service) => (
            <label key={service.id} className={styles.card}>
              <input
                type="radio"
                name="service"
                value={service.id}
                defaultChecked={service.id === initialServiceId}
                required
                className={styles.radio}
              />
              {t("serviceOption", {
                name: service.name[language],
                price: formatUsd(service.priceCents),
              })}
            </label>
          ))}
        </div>
      </fieldset>
    </form>
  );
}
