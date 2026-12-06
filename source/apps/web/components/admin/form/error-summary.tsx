"use client";

import { useTranslations } from "next-intl";
import { MessageBand } from "./message-band";

// The band at the top of a refused form (F-08 screen 09): how many fields to
// fix and their labels, in the form's order.
export function ErrorSummary({ labels }: { labels: readonly string[] }) {
  const t = useTranslations("Admin.Form");
  if (labels.length === 0) return null;
  return (
    <MessageBand tone="error">
      {t("summary", { count: labels.length, fields: labels.join(", ") })}
    </MessageBand>
  );
}
