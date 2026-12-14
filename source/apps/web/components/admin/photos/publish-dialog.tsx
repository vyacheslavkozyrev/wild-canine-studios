"use client";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import {
  publishGalleryRequest,
  type PublishedResult,
} from "../../../lib/gallery-requests";
import { formatAdminInstantDay } from "../../../site/format";
import { ConfirmDialog } from "../content/confirm-dialog";
import styles from "./photos.module.css";

export interface PublishFactsData {
  readonly clientEmail: string;
  readonly language: "en" | "es";
  readonly closesAt: string;
  readonly windowDays: number;
}

const KNOWN_ERRORS = ["not_publishable", "already_published", "not_configured"];

// The confirmation before the gallery is published (F-18 AC-003; screen 03): it names the
// client, the photo count, the close date and that photos can no longer be added or removed.
// Nothing is published until Publish gallery; Cancel or Escape closes it.
export function PublishDialog({
  bookingId,
  clientName,
  photoCount,
  facts,
  onCancel,
  onPublished,
}: {
  bookingId: string;
  clientName: string;
  photoCount: number;
  facts: PublishFactsData;
  onCancel: () => void;
  onPublished: (result: PublishedResult) => void;
}) {
  const t = useTranslations("Admin.Photos.publish");
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  const confirm = async () => {
    if (busy.current) return;
    busy.current = true;
    const outcome = await publishGalleryRequest(bookingId);
    busy.current = false;
    if (outcome.ok) {
      onPublished(outcome.value);
      return;
    }
    setError(
      t(
        `dialog.error.${KNOWN_ERRORS.includes(outcome.code) ? outcome.code : "failed"}`,
      ),
    );
  };

  return (
    <ConfirmDialog
      title={t("dialog.title")}
      text={t("dialog.client", {
        name: clientName,
        email: facts.clientEmail,
      })}
      cancelLabel={t("dialog.cancel")}
      confirmLabel={t("dialog.confirm")}
      tone="primary"
      error={error}
      onCancel={onCancel}
      onConfirm={() => void confirm()}
    >
      <ul className={styles.dialogFacts}>
        <li>{t("dialog.count", { count: photoCount })}</li>
        <li>
          {t("dialog.closes", {
            date: formatAdminInstantDay(facts.closesAt),
            days: facts.windowDays,
          })}
        </li>
        <li>{t("dialog.noChange")}</li>
        <li>{t("dialog.email")}</li>
        <li>{t("dialog.language", { language: facts.language })}</li>
      </ul>
    </ConfirmDialog>
  );
}
