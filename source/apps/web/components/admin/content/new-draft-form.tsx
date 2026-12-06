"use client";

import type { PolicyId, PolicyVersionDocument } from "@wcs/core";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormFooter } from "../form/form-footer";
import { MessageBand } from "../form/message-band";
import { SaveButton } from "../form/save-button";
import { AdminTextInput } from "../form/text-input";
import { useAdminSave } from "../form/use-admin-save";
import styles from "./content.module.css";

// The new draft form (F-08 AC-034, AC-038; screen 15): a copy of the
// published version's texts; `core` refuses a version and nothing is created.

export const policyUrl = (id: PolicyId) => `/api/admin/content/policies/${id}`;

export function NewDraftForm(props: {
  readonly policyName: string;
  readonly published: PolicyVersionDocument;
  readonly suggested: string;
}) {
  const { policyId, version: from, title, body } = props.published;
  const t = useTranslations("Admin");
  const router = useRouter();
  const [version, setVersion] = useState(props.suggested);
  const versionsPage = `/admin/content/policies/${policyId}`;
  const saving = useAdminSave({
    url: policyUrl(policyId),
    method: "POST",
    fields: ["version"],
    messageValues: { published: from, suggested: props.suggested },
    onSaved: () => router.push(versionsPage),
  });

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        void saving.save({ version, legalReview: "pending", title, body });
      }}
    >
      <AdminTextInput
        field="version"
        label={t("Policies.version")}
        value={version}
        error={saving.fieldErrors.version}
        onChange={setVersion}
      />
      {saving.formError === null ? null : (
        <MessageBand tone="error">{saving.formError}</MessageBand>
      )}
      <FormFooter
        backHref={versionsPage}
        backLabel={t("Policies.backTo", { policy: props.policyName })}
      >
        <SaveButton saving={saving.saving} label={t("Policies.create")} />
      </FormFooter>
    </form>
  );
}
