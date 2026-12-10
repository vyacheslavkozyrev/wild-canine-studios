"use client";

import { MAX_PORTFOLIO_FILTERS, type LocalizedText } from "@wcs/core";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { AdminTextInput } from "../form/text-input";
import { MessageBand } from "../form/message-band";
import { SaveButton } from "../form/save-button";
import formStyles from "../form/form.module.css";
import styles from "./filters.module.css";
import { type Notice, useFilterNameForm } from "./use-filter-name-form";

// "Add a filter" (F-31 AC-007; screens 01, 02 and 10): both names, the key
// is made from the English one. At 12 filters the form gives way to its
// message.

const EMPTY: LocalizedText = { en: "", es: "" };

export function FilterAddForm({
  others,
  onNotice,
}: {
  readonly others: readonly LocalizedText[];
  readonly onNotice: (notice: Notice | null) => void;
}) {
  const t = useTranslations("Admin.PortfolioFilters");
  const router = useRouter();
  const form = useFilterNameForm({
    method: "POST",
    scope: "add",
    initial: EMPTY,
    others,
    savedText: t("added"),
    onSaved: () => router.refresh(),
    onNotice,
  });
  const heading = <h2 className={styles.formTitle}>{t("add.title")}</h2>;
  if (others.length >= MAX_PORTFOLIO_FILTERS) {
    return (
      <section className={styles.addForm} aria-label={t("add.title")}>
        {heading}
        <MessageBand tone="info">{t("limit")}</MessageBand>
      </section>
    );
  }
  return (
    <section className={styles.addForm} aria-label={t("add.title")}>
      {heading}
      <form
        className={styles.nameForm}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void form.submit();
        }}
      >
        <AdminTextInput
          field={form.fieldOf("en")}
          label={t("add.english")}
          hint={t("add.required")}
          value={form.name.en}
          error={form.errorOf("en")}
          onChange={(value) => form.setName("en", value)}
        />
        <AdminTextInput
          field={form.fieldOf("es")}
          label={t("add.spanish")}
          hint={t("add.required")}
          value={form.name.es}
          error={form.errorOf("es")}
          onChange={(value) => form.setName("es", value)}
        />
        <p className={formStyles.note}>{t("add.note")}</p>
        <div>
          <SaveButton saving={form.saving} label={t("add.submit")} />
        </div>
      </form>
    </section>
  );
}
