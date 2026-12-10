import type { AdminPortfolioFilter } from "@wcs/server";
import { useTranslations } from "next-intl";
import styles from "./filters.module.css";

// The portfolio filters in the order the site shows them (F-31 AC-006,
// screens 01 and 10): a table from 1024 px, each filter a card below, with
// both names and the number of photos that use it, published or not.

export function FiltersList({
  filters,
  labelledBy,
}: {
  filters: readonly AdminPortfolioFilter[];
  /** The id of the heading that names the list. */
  labelledBy: string;
}) {
  const t = useTranslations("Admin.PortfolioFilters");
  return (
    <table className={styles.table} aria-labelledby={labelledBy}>
      <thead>
        <tr>
          <th scope="col">{t("columns.english")}</th>
          <th scope="col">{t("columns.spanish")}</th>
          <th scope="col">{t("columns.usedBy")}</th>
        </tr>
      </thead>
      <tbody>
        {filters.map(({ filter, photoCount }) => (
          <tr key={filter.key} className={styles.row}>
            <th scope="row" className={styles.english}>
              {filter.name.en}
            </th>
            <td className={styles.spanish}>{filter.name.es}</td>
            <td className={styles.used}>{t("used", { count: photoCount })}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
