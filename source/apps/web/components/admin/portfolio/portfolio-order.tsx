"use client";

import { useTranslations } from "next-intl";
import { type ComponentProps, useEffect, useRef, useState } from "react";
import { MessageBand } from "../form/message-band";
import { useAdminSave } from "../form/use-admin-save";
import {
  type MoveDirection,
  moveButtonId,
  PortfolioList,
} from "./portfolio-list";
import styles from "./portfolio.module.css";

// The order of the photos (F-10 AC-019; screens 07, 08 and 18): a Move button
// swaps the photo with its neighbour and saves the whole order through the
// admin route, without reloading the page. A failed save puts the stored
// order back.

// The list's photos, typed from the list: a client file does not import
// `@wcs/server`.
type Photos = ComponentProps<typeof PortfolioList>["photos"];

export const ORDER_URL = "/api/admin/portfolio/order";

/** Focus on a photo's Move button, or its other one when the move took the
 * photo to an end of the list, where that button is left out. */
function focusMoveButton(id: string, direction: MoveDirection) {
  const other = direction === "up" ? "down" : "up";
  (
    document.getElementById(moveButtonId(id, direction)) ??
    document.getElementById(moveButtonId(id, other))
  )?.focus();
}

export function PortfolioOrder({
  photos,
  filterNames,
  labelledBy,
}: {
  photos: Photos;
  /** The English name of each filter by its key (F-31 AC-013). */
  filterNames: ComponentProps<typeof PortfolioList>["filterNames"];
  /** The id of the heading that names the list. */
  labelledBy: string;
}) {
  const t = useTranslations("Admin.Portfolio");
  const [stored, setStored] = useState(photos);
  const [shown, setShown] = useState(photos);
  // A new object on every move, so the same button gets focus again.
  const [focus, setFocus] = useState<{
    id: string;
    direction: MoveDirection;
  } | null>(null);
  // Set at once, before the state shows the save, so a second press in the
  // same moment is ignored too.
  const busy = useRef(false);
  const saving = useAdminSave<unknown>({ url: ORDER_URL, fields: [] });

  useEffect(() => {
    if (focus !== null) focusMoveButton(focus.id, focus.direction);
  }, [focus]);

  async function move(index: number, direction: MoveDirection) {
    const other = direction === "up" ? index - 1 : index + 1;
    const moved = shown[index];
    const neighbour = shown[other];
    if (busy.current || moved === undefined || neighbour === undefined) return;
    busy.current = true;
    const next = [...shown];
    next[index] = neighbour;
    next[other] = moved;
    setShown(next);
    setFocus({ id: moved.photo.id, direction });
    const answered = await saving.save({
      ids: next.map((entry) => entry.photo.id),
    });
    // A success saved the order sent; its answer is not rendered.
    if (answered !== null) setStored(next);
    setShown(answered === null ? stored : next);
    setFocus({ id: moved.photo.id, direction });
    busy.current = false;
  }

  return (
    <>
      {saving.state === "saved" ? (
        <div className={styles.orderMessage}>
          <MessageBand tone="success">{t("orderSaved")}</MessageBand>
        </div>
      ) : null}
      {saving.state === "refused" || saving.state === "failed" ? (
        <div className={styles.orderMessage}>
          <MessageBand tone="error">{t("orderFailed")}</MessageBand>
        </div>
      ) : null}
      <PortfolioList
        photos={shown}
        filterNames={filterNames}
        labelledBy={labelledBy}
        saving={saving.saving}
        onMove={(index, direction) => void move(index, direction)}
      />
    </>
  );
}
