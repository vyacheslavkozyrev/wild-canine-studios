"use client";

import { canPublishGallery } from "@wcs/core";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import type { PublishedResult } from "../../../lib/gallery-requests";
import { formatAdminInstantDay } from "../../../site/format";
import formStyles from "../form/form.module.css";
import styles from "./photos.module.css";
import { PublishDialog, type PublishFactsData } from "./publish-dialog";
import type { PhotoListData } from "./use-photo-refresh";

const HINTS = {
  both: "blocked.hintBoth",
  working: "blocked.hintWorking",
  failed: "blocked.hintFailed",
} as const;

// The Publish the gallery panel of the Photos page (F-18 AC-001, AC-002, AC-003, AC-010;
// screens 01 to 03). It follows the live counts of the list, so it enables itself when the
// last photo is ready; the reason it is disabled stays on the page, not only in a tooltip.
export function PublishPanel({
  bookingId,
  clientName,
  counts,
  facts,
  onPublished,
}: {
  bookingId: string;
  clientName: string;
  counts: PhotoListData["counts"];
  facts: PublishFactsData | undefined;
  onPublished: (result: PublishedResult) => void;
}) {
  const t = useTranslations("Admin.Photos.publish");
  const reasonId = useId();
  const [asking, setAsking] = useState(false);
  const decision = canPublishGallery("in_editing", counts);
  const ready = decision.ok && facts !== undefined;

  let reason: string[] = [];
  if (!decision.ok && decision.block.reason === "photos_not_ready") {
    const working = decision.block.uploading + decision.block.processing;
    const failed = decision.block.failed;
    const kind =
      working > 0 && failed > 0 ? "both" : working > 0 ? "working" : "failed";
    reason = [
      t(`blocked.${kind}`, { working, failed }),
      t(HINTS[kind], { failed }),
    ];
  } else if (!decision.ok && decision.block.reason === "no_photos") {
    reason = [t("blocked.none")];
  } else if (decision.ok && facts === undefined) {
    reason = [t("blocked.unavailable")];
  }

  return (
    <section className={styles.publish} aria-labelledby={`${reasonId}-title`}>
      <div className={styles.publishBody}>
        <h2 id={`${reasonId}-title`} className={styles.publishTitle}>
          {t("title")}
        </h2>
        {ready ? (
          <>
            <p className={styles.publishText} id={reasonId}>
              {t("ready", { count: counts.total })}
            </p>
            <p className={styles.publishText}>
              {t("closes", {
                days: facts.windowDays,
                date: formatAdminInstantDay(facts.closesAt),
              })}
            </p>
          </>
        ) : (
          <div id={reasonId}>
            {reason.map((line) => (
              <p key={line} className={styles.publishText}>
                {line}
              </p>
            ))}
          </div>
        )}
      </div>
      <button
        type="button"
        className={formStyles.primary}
        disabled={!ready}
        aria-describedby={reasonId}
        onClick={() => setAsking(true)}
      >
        {t("button")}
      </button>
      {asking && ready ? (
        <PublishDialog
          bookingId={bookingId}
          clientName={clientName}
          photoCount={counts.total}
          facts={facts}
          onCancel={() => setAsking(false)}
          onPublished={(result) => {
            setAsking(false);
            onPublished(result);
          }}
        />
      ) : null}
    </section>
  );
}
