import type { ServiceDocument } from "@wcs/core";
import Link from "next/link";
import { adminTranslator } from "../../../i18n/admin";
import { formatDollars } from "../../../site/format";
import styles from "./services.module.css";

// The services, active and inactive, in sort order (F-11 AC-004, screens 01,
// 02 and 13): a table from 1024 px, each row a card below; the name opens the
// service.
export function ServicesList({
  services,
  labelledBy,
}: {
  services: readonly ServiceDocument[];
  /** The id of the heading that names the list. */
  labelledBy: string;
}) {
  const t = adminTranslator();
  return (
    <table className={styles.table} aria-labelledby={labelledBy}>
      <thead>
        <tr>
          <th scope="col">{t("Services.columns.service")}</th>
          <th scope="col">{t("Services.columns.length")}</th>
          <th scope="col">{t("Services.columns.photos")}</th>
          <th scope="col">{t("Services.columns.price")}</th>
          <th scope="col">{t("Services.columns.availability")}</th>
          <th scope="col">{t("Services.columns.status")}</th>
        </tr>
      </thead>
      <tbody>
        {services.map((service) => (
          <tr key={service.id} className={styles.row}>
            <th scope="row" className={styles.name}>
              <Link href={`/admin/services/${service.id}`}>
                {service.name.en}
              </Link>
            </th>
            <td className={styles.length}>
              {t("Services.length", { minutes: service.sessionMinutes })}
            </td>
            <td className={styles.photos}>
              {t("Services.photos", { count: service.photoCount })}
            </td>
            <td className={styles.price}>
              {formatDollars(service.priceCents)}
            </td>
            <td className={styles.availability}>
              {t(`Services.availability.${service.availability}`)}
            </td>
            <td className={styles.status}>
              <span
                className={`${styles.tag} ${service.active ? styles.active : styles.inactive}`}
              >
                {service.active
                  ? t("Services.status.active")
                  : t("Services.status.inactive")}
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
