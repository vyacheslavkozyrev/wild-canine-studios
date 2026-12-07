"use client";

import type { ServiceDocument } from "@wcs/core";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { MessageBand } from "../form/message-band";
import { useAdminSave } from "../form/use-admin-save";
import {
  type MoveDirection,
  moveButtonId,
  ServicesList,
} from "./services-list";
import styles from "./services.module.css";

// The order of the services (F-11 AC-015, AC-016; screens 01, 02, 05, 13):
// a Move button swaps the service with its neighbour and saves the whole
// order through the admin route, without reloading the page, so the rest of
// the page keeps what was typed. A failed save puts the stored order back.

export const ORDER_URL = "/api/admin/services/order";

/** Focus on a service's Move button, or its other one when the move took
 * the service to an end of the list, where that button is left out. */
function focusMoveButton(id: string, direction: MoveDirection) {
  const other = direction === "up" ? "down" : "up";
  (
    document.getElementById(moveButtonId(id, direction)) ??
    document.getElementById(moveButtonId(id, other))
  )?.focus();
}

export function ServicesOrder({
  services,
  labelledBy,
}: {
  services: readonly ServiceDocument[];
  /** The id of the heading that names the list. */
  labelledBy: string;
}) {
  const t = useTranslations("Admin.Services");
  const [stored, setStored] = useState(services);
  const [shown, setShown] = useState(services);
  // A new object on every move, so the same button gets focus again.
  const [focus, setFocus] = useState<{
    id: string;
    direction: MoveDirection;
  } | null>(null);
  // Set at once, before the state shows the save, so a second press in the
  // same moment is ignored too.
  const busy = useRef(false);
  const saving = useAdminSave<readonly ServiceDocument[]>({
    url: ORDER_URL,
    fields: [],
  });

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
    setFocus({ id: moved.id, direction });
    const answered = await saving.save({
      ids: next.map((service) => service.id),
    });
    // A success saved the order sent; its answer lists the services in it,
    // and an answer that is not a list is not rendered.
    const saved =
      answered === null ? null : Array.isArray(answered) ? answered : next;
    if (saved !== null) setStored(saved);
    setShown(saved ?? stored);
    setFocus({ id: moved.id, direction });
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
      <ServicesList
        services={shown}
        labelledBy={labelledBy}
        saving={saving.saving}
        onMove={(index, direction) => void move(index, direction)}
      />
    </>
  );
}
