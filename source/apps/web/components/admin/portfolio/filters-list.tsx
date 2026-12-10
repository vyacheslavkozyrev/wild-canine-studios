"use client";

import type { PortfolioFilterItem } from "@wcs/core";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { MessageBand } from "../form/message-band";
import { FilterAddForm } from "./filter-add-form";
import { FilterRename } from "./filter-rename";
import styles from "./filters.module.css";
import type { Notice } from "./use-filter-name-form";

// The portfolio filters in the order the site shows them (F-31 AC-006,
// AC-007, AC-008, screens 01 to 03 and 10): a table from 1024 px, each filter
// a card below, with both names and the number of photos that use it,
// published or not; Rename opens a panel under the row; "Add a filter" is
// below the list.

/** The id of a filter's Rename button, for the focus after its panel closes. */
const renameButtonId = (key: string) => `rename-${key}`;

export function FiltersList({
  filters,
  labelledBy,
}: {
  filters: readonly {
    readonly filter: PortfolioFilterItem;
    readonly photoCount: number;
  }[];
  /** The id of the heading that names the list. */
  labelledBy: string;
}) {
  const t = useTranslations("Admin.PortfolioFilters");
  const [renaming, setRenaming] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const names = filters.map(({ filter }) => filter.name);

  function closeRename(key: string) {
    setRenaming(null);
    document.getElementById(renameButtonId(key))?.focus();
  }

  return (
    <>
      {notice === null ? null : (
        <div className={styles.notice}>
          <MessageBand tone={notice.tone}>{notice.text}</MessageBand>
        </div>
      )}
      <table className={styles.table} aria-labelledby={labelledBy}>
        <thead>
          <tr>
            <th scope="col">{t("columns.english")}</th>
            <th scope="col">{t("columns.spanish")}</th>
            <th scope="col">{t("columns.usedBy")}</th>
            <th scope="col">{t("actions")}</th>
          </tr>
        </thead>
        <tbody>
          {filters.map(({ filter, photoCount }) => (
            <FilterRows
              key={filter.key}
              filter={filter}
              photoCount={photoCount}
              open={renaming === filter.key}
              others={names.filter((name) => name !== filter.name)}
              onOpen={() => {
                setNotice(null);
                setRenaming(filter.key);
              }}
              onClose={(saved) => {
                if (!saved) setNotice(null);
                closeRename(filter.key);
              }}
              onNotice={setNotice}
            />
          ))}
        </tbody>
      </table>
      <FilterAddForm others={names} onNotice={setNotice} />
    </>
  );
}

function FilterRows({
  filter,
  photoCount,
  open,
  others,
  onOpen,
  onClose,
  onNotice,
}: {
  filter: PortfolioFilterItem;
  photoCount: number;
  open: boolean;
  others: PortfolioFilterItem["name"][];
  onOpen: () => void;
  onClose: (saved: boolean) => void;
  onNotice: (notice: Notice | null) => void;
}) {
  const t = useTranslations("Admin.PortfolioFilters");
  return (
    <>
      <tr className={styles.row}>
        <th scope="row" className={styles.english}>
          {filter.name.en}
        </th>
        <td className={styles.spanish}>{filter.name.es}</td>
        <td className={styles.used}>{t("used", { count: photoCount })}</td>
        <td className={styles.actions}>
          <button
            type="button"
            id={renameButtonId(filter.key)}
            className={styles.rowButton}
            aria-expanded={open}
            aria-label={t("renameLabel", { name: filter.name.en })}
            onClick={onOpen}
          >
            {t("rename")}
          </button>
        </td>
      </tr>
      {open ? (
        <tr className={styles.panelRow}>
          <td colSpan={4}>
            <FilterRename
              filter={filter}
              others={others}
              onClose={onClose}
              onNotice={onNotice}
            />
          </td>
        </tr>
      ) : null}
    </>
  );
}
