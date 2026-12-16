"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import styles from "./gallery.module.css";
import {
  OrderCard,
  type OrderAction,
  type OrderSelectionView,
} from "./order-card";
import { OrderNotice } from "./order-notice";
import {
  noticeKindOf,
  selectionModeOf,
  type PaymentReturn,
} from "./order-state";
import { OrderBar } from "./order-sheet";
import { PhotoGrid } from "./photo-grid";
import type { GridPhoto } from "./preview-path";

// A change goes through the site's HTTP routes, as the client component may not call `server`.
const REFRESH_MS = 3000;

const GALLERY_URL = (token: string, route: string) =>
  `/api/gallery/${encodeURIComponent(token)}/${route}`;

// The chosen set lives here, so the grid, the order card and the phone bar share it (F-19
// AC-002, AC-009, AC-015, AC-018). A tick is saved at once and goes back if the save fails;
// each saved tick refreshes the server's lines and totals (the page never adds prices up),
// and Pay waits until the saved selection and the ticked one agree.
export function GallerySelection({
  token,
  photos,
  total,
  selection,
  serviceName,
  payment,
  children,
}: {
  token: string;
  photos: readonly GridPhoto[];
  total: number;
  selection: OrderSelectionView;
  serviceName: string;
  /** The `?payment=` return of Checkout: it picks the wording only; the state is the order's. */
  payment: PaymentReturn | undefined;
  /** The "Showing N of M" line and the "Show more photos" link, below the grid. */
  children: ReactNode;
}) {
  const router = useRouter();
  const [chosen, setChosen] = useState<ReadonlySet<string>>(
    () => new Set(selection.chosenPhotoIds),
  );
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<OrderAction["busy"]>(undefined);
  const [error, setError] = useState<OrderAction["error"]>(undefined);
  const [saving, setSaving] = useState(0);

  async function toggle(photoId: string) {
    const selected = !chosen.has(photoId);
    const apply = (value: boolean) =>
      setChosen((current) => {
        const next = new Set(current);
        if (value) next.add(photoId);
        else next.delete(photoId);
        return next;
      });
    apply(selected);
    setFailed(false);
    setError(undefined);
    setSaving((n) => n + 1);
    try {
      const response = await fetch(GALLERY_URL(token, "selection"), {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ photoId, selected }),
      });
      if (!response.ok) {
        // A refused unlock: the page shows the password form again.
        if (response.status === 403) router.refresh();
        throw new Error("not saved");
      }
      router.refresh();
    } catch {
      apply(!selected);
      setFailed(true);
    } finally {
      setSaving((n) => n - 1);
    }
  }

  const mode = selectionModeOf(selection, payment);
  const notice = noticeKindOf(selection, payment, error === "failed");

  // After the return from Checkout the order may still await its webhook: look again until
  // the server's view says paid (AC-016); the page never changes state itself.
  useEffect(() => {
    if (mode !== "locked") return;
    const timer = setInterval(() => router.refresh(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [mode, router]);

  const kind = selection.payable === "confirm" ? "confirm" : "pay";
  async function run() {
    setBusy(kind);
    setError(undefined);
    try {
      const response = await fetch(GALLERY_URL(token, kind), {
        method: "POST",
      });
      if (kind === "confirm" && response.ok) {
        router.refresh();
        setBusy(undefined);
        return;
      }
      if (kind === "pay" && response.ok) {
        const body = (await response.json()) as { url?: unknown };
        if (typeof body.url === "string") {
          window.location.assign(body.url);
          return;
        }
      }
      if (response.status === 409) router.refresh();
      setError(response.status === 503 ? "notSetUp" : "failed");
    } catch {
      setError("failed");
    }
    setBusy(undefined);
  }

  const inSync = saving === 0 && chosen.size === selection.selectedCount;
  const summary = {
    selection,
    serviceName,
    count: chosen.size,
    inSync,
    action: { busy, error, run: () => void run() },
    finishing: mode === "locked",
  };

  return (
    <>
      {notice !== undefined && <OrderNotice kind={notice} />}
      <div className={styles.selectLayout}>
        <div className={styles.selectMain}>
          <PhotoGrid
            token={token}
            photos={photos}
            total={total}
            chosen={chosen}
            failed={failed}
            onToggle={(photoId) => void toggle(photoId)}
            includedCount={selection.includedCount}
            extraPhotoCents={selection.extraPhotoCents}
            mode={mode}
          />
          {children}
        </div>
        <div className={styles.selectSide}>
          <OrderCard {...summary} />
        </div>
        <OrderBar {...summary} />
      </div>
    </>
  );
}
