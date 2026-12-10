"use client";

import type { LocalizedText, PortfolioFilterItem } from "@wcs/core";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { AdminTextInput } from "../form/text-input";
import { SaveButton } from "../form/save-button";
import formStyles from "../form/form.module.css";
import styles from "./filters.module.css";
import { type Notice, useFilterNameForm } from "./use-filter-name-form";

// The rename panel under a filter's row (F-31 AC-008; screens 01 and 03):
// both names, and the note that the link key stays. Save and Cancel are
// inactive while saving; a failure keeps the panel and the typed text.

export function FilterRename({
  filter,
  others,
  onClose,
  onNotice,
}: {
  readonly filter: PortfolioFilterItem;
  /** The names of the other filters. */
  readonly others: readonly LocalizedText[];
  /** Closes the panel; `saved` is true after a successful save. */
  readonly onClose: (saved: boolean) => void;
  readonly onNotice: (notice: Notice | null) => void;
}) {
  const t = useTranslations("Admin.PortfolioFilters");
  const router = useRouter();
  const form = useFilterNameForm({
    method: "PUT",
    scope: "rename",
    filterKey: filter.key,
    initial: filter.name,
    others,
    savedText: t("saved"),
    onSaved: () => {
      router.refresh();
      onClose(true);
    },
    onNotice,
  });
  return (
    <form
      className={styles.renamePanel}
      noValidate
      aria-label={t("renamePanel.title", { name: filter.name.en })}
      onSubmit={(event) => {
        event.preventDefault();
        void form.submit();
      }}
    >
      <h3 className={styles.formTitle}>
        {t("renamePanel.title", { name: filter.name.en })}
      </h3>
      <AdminTextInput
        field={form.fieldOf("en")}
        label={t("renamePanel.english")}
        hint={t("renamePanel.required")}
        value={form.name.en}
        error={form.errorOf("en")}
        onChange={(value) => form.setName("en", value)}
      />
      <AdminTextInput
        field={form.fieldOf("es")}
        label={t("renamePanel.spanish")}
        hint={t("renamePanel.required")}
        value={form.name.es}
        error={form.errorOf("es")}
        onChange={(value) => form.setName("es", value)}
      />
      <p className={formStyles.note}>
        {t("renamePanel.key", { key: filter.key })}
      </p>
      <div className={styles.panelActions}>
        <button
          type="button"
          className={formStyles.secondary}
          disabled={form.saving}
          onClick={() => onClose(false)}
        >
          {t("renamePanel.cancel")}
        </button>
        <SaveButton saving={form.saving} />
      </div>
    </form>
  );
}
