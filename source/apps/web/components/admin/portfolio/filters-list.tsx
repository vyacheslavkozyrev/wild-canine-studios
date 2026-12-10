"use client";

import type { PortfolioFilterItem } from "@wcs/core";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { MessageBand } from "../form/message-band";
import { FilterAddForm } from "./filter-add-form";
import { FilterRemove } from "./filter-remove";
import { FilterRename } from "./filter-rename";
import styles from "./filters.module.css";
import { FILTERS_URL, type Notice } from "./use-filter-name-form";
import { useAdminSave } from "../form/use-admin-save";

// The portfolio filters in the order the site shows them (F-31 AC-006,
// AC-007, AC-008, screens 01 to 03 and 10): a table from 1024 px, each filter
// a card below, with both names and the number of photos that use it,
// published or not; Move up / Move down swap the filter with its neighbour and
// save the order at once (AC-009); Rename opens a panel under the row; Remove
// asks first or is refused (AC-010); "Add a filter" is below the list.

export const FILTER_ORDER_URL = `${FILTERS_URL}/order`;

type Direction = "up" | "down";

/** The id of a filter's Move button, for the focus after a move. */
const moveButtonId = (key: string, direction: Direction) =>
  `move-${key}-${direction}`;

/** Focus on a filter's Move button, or its other one when the move took the
 * filter to an end of the list, where that button is left out. */
function focusMoveButton(key: string, direction: Direction) {
  const other = direction === "up" ? "down" : "up";
  (
    document.getElementById(moveButtonId(key, direction)) ??
    document.getElementById(moveButtonId(key, other))
  )?.focus();
}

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
  // The keys in the order moved to, none while the stored order is shown. A
  // key that is gone is left out and a new one comes last.
  const [order, setOrder] = useState<readonly string[] | null>(null);
  // A new object on every move, so the same button gets focus again.
  const [focus, setFocus] = useState<{
    key: string;
    direction: Direction;
  } | null>(null);
  // Set at once, so a second press in the same moment is ignored too.
  const busy = useRef(false);
  const saving = useAdminSave<unknown>({ url: FILTER_ORDER_URL, fields: [] });
  const shown =
    order === null
      ? filters
      : [
          ...order.flatMap((key) =>
            filters.filter(({ filter }) => filter.key === key),
          ),
          ...filters.filter(({ filter }) => !order.includes(filter.key)),
        ];
  const names = shown.map(({ filter }) => filter.name);

  useEffect(() => {
    if (focus !== null) focusMoveButton(focus.key, focus.direction);
  }, [focus]);

  async function move(index: number, direction: Direction) {
    const other = direction === "up" ? index - 1 : index + 1;
    const moved = shown[index];
    const neighbour = shown[other];
    if (busy.current || moved === undefined || neighbour === undefined) return;
    busy.current = true;
    const next = [...shown];
    next[index] = neighbour;
    next[other] = moved;
    const before = order;
    setNotice(null);
    setOrder(next.map(({ filter }) => filter.key));
    setFocus({ key: moved.filter.key, direction });
    const answered = await saving.save({
      keys: next.map(({ filter }) => filter.key),
    });
    if (answered === null) setOrder(before);
    setNotice(
      answered === null
        ? { tone: "error", text: t("orderFailed") }
        : { tone: "success", text: t("orderSaved") },
    );
    setFocus({ key: moved.filter.key, direction });
    busy.current = false;
  }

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
          {shown.map(({ filter, photoCount }, index) => (
            <FilterRows
              key={filter.key}
              filter={filter}
              photoCount={photoCount}
              first={index === 0}
              last={index === shown.length - 1}
              moving={saving.saving}
              onMove={(direction) => void move(index, direction)}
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
  first,
  last,
  moving,
  onMove,
  open,
  others,
  onOpen,
  onClose,
  onNotice,
}: {
  filter: PortfolioFilterItem;
  photoCount: number;
  first: boolean;
  last: boolean;
  /** While the order saves, every Move button is inactive. */
  moving: boolean;
  onMove: (direction: Direction) => void;
  open: boolean;
  others: PortfolioFilterItem["name"][];
  onOpen: () => void;
  onClose: (saved: boolean) => void;
  onNotice: (notice: Notice | null) => void;
}) {
  const t = useTranslations("Admin.PortfolioFilters");
  const moveButton = (direction: Direction) => (
    <button
      type="button"
      id={moveButtonId(filter.key, direction)}
      className={styles.rowButton}
      aria-label={t(`move.${direction}Label`, { name: filter.name.en })}
      aria-disabled={moving ? "true" : undefined}
      onClick={() => {
        if (!moving) onMove(direction);
      }}
    >
      {t(`move.${direction}`)}
    </button>
  );
  return (
    <>
      <tr className={styles.row}>
        <th scope="row" className={styles.english}>
          {filter.name.en}
        </th>
        <td className={styles.spanish}>{filter.name.es}</td>
        <td className={styles.used}>{t("used", { count: photoCount })}</td>
        <td className={styles.actions}>
          {first ? null : moveButton("up")}
          {last ? null : moveButton("down")}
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
          <FilterRemove
            filter={filter}
            photoCount={photoCount}
            isLast={first && last}
            onNotice={onNotice}
          />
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
