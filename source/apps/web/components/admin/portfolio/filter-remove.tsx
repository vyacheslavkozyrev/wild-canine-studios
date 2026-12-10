"use client";

import type { PortfolioFilterItem } from "@wcs/core";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmDialog } from "../content/confirm-dialog";
import { useAdminSave } from "../form/use-admin-save";
import styles from "./filters.module.css";
import { FILTERS_URL, type Notice } from "./use-filter-name-form";

// "Remove" on a filter's row (F-31 AC-010; screens 02, 04 and 10): a filter
// that photos use, or the last one, is refused on the page with its message
// and no dialog; any other asks first, with focus on "Keep". The route
// refuses again (409) when the list changed meanwhile, and says so the same
// way.

export function FilterRemove({
  filter,
  photoCount,
  isLast,
  onNotice,
}: {
  readonly filter: PortfolioFilterItem;
  readonly photoCount: number;
  /** Whether it is the only filter left. */
  readonly isLast: boolean;
  readonly onNotice: (notice: Notice | null) => void;
}) {
  const t = useTranslations("Admin.PortfolioFilters.remove");
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const name = filter.name.en;
  const refuse = (text: string) => {
    setAsking(false);
    onNotice({ tone: "error", text });
  };
  const removing = useAdminSave<unknown>({
    url: FILTERS_URL,
    method: "DELETE",
    fields: [],
    onSaved: () => {
      setAsking(false);
      onNotice({ tone: "success", text: t("done") });
      router.refresh();
    },
    refusal: (code) => {
      if (code === "filter_in_use") {
        refuse(t("inUse", { name, count: Math.max(photoCount, 1) }));
        return "failed";
      }
      if (code === "last_filter") {
        refuse(t("last"));
        return "failed";
      }
      return "failed";
    },
  });
  // Set by a failed answer, cleared when the dialog opens again.
  const [failed, setFailed] = useState(false);

  function open() {
    onNotice(null);
    if (isLast) onNotice({ tone: "error", text: t("last") });
    else if (photoCount > 0) {
      onNotice({
        tone: "error",
        text: t("inUse", { name, count: photoCount }),
      });
    } else {
      setFailed(false);
      setAsking(true);
    }
  }

  return (
    <>
      <button
        type="button"
        className={`${styles.rowButton} ${styles.removeButton}`}
        aria-label={t("label", { name })}
        onClick={open}
      >
        {t("button")}
      </button>
      {asking ? (
        <ConfirmDialog
          title={t("title", { name })}
          text={t("text")}
          cancelLabel={t("keep")}
          confirmLabel={t("confirm")}
          tone="danger"
          error={failed ? t("failed") : null}
          onCancel={() => setAsking(false)}
          onConfirm={() => {
            if (removing.saving) return;
            void removing
              .save({ key: filter.key })
              .then((saved) => setFailed(saved === null));
          }}
        />
      ) : null}
    </>
  );
}
