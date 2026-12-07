import type { ServiceDocument } from "@wcs/core";
import { useTranslations } from "next-intl";
import { formatDollars } from "../../../site/format";
import { LeaveLink } from "../form/unsaved-changes";
import styles from "./services.module.css";

// The services, active and inactive, in sort order (F-11 AC-004, AC-015,
// screens 01, 02 and 13): a table from 1024 px, each row a card below; the
// name opens the service (asking first when the prices have unsaved edits,
// AC-025), the Move buttons move it one place. Rendered by
// `ServicesOrder`, which holds the order.

export type MoveDirection = "up" | "down";

/** The id of a service's Move button, for the focus after a move. */
export const moveButtonId = (id: string, direction: MoveDirection) =>
  `move-${id}-${direction}`;

export function ServicesList({
  services,
  labelledBy,
  saving,
  onMove,
}: {
  services: readonly ServiceDocument[];
  /** The id of the heading that names the list. */
  labelledBy: string;
  /** While the order is saving, every Move button is inactive. */
  saving: boolean;
  onMove: (index: number, direction: MoveDirection) => void;
}) {
  const t = useTranslations("Admin");
  const moveButton = (
    service: ServiceDocument,
    index: number,
    direction: MoveDirection,
  ) => (
    <button
      type="button"
      id={moveButtonId(service.id, direction)}
      className={`${styles.move} ${direction === "up" ? styles.moveUp : styles.moveDown}`}
      aria-label={
        direction === "up"
          ? t("Services.move.upLabel", { name: service.name.en })
          : t("Services.move.downLabel", { name: service.name.en })
      }
      aria-disabled={saving ? "true" : undefined}
      onClick={() => {
        if (!saving) onMove(index, direction);
      }}
    >
      {direction === "up" ? t("Services.move.up") : t("Services.move.down")}
    </button>
  );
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
          <th scope="col">{t("Services.columns.order")}</th>
        </tr>
      </thead>
      <tbody>
        {services.map((service, index) => (
          <tr key={service.id} className={styles.row}>
            <th scope="row" className={styles.name}>
              <LeaveLink href={`/admin/services/${service.id}`}>
                {service.name.en}
              </LeaveLink>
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
            <td className={styles.order}>
              {index > 0 ? moveButton(service, index, "up") : null}
              {index < services.length - 1
                ? moveButton(service, index, "down")
                : null}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
