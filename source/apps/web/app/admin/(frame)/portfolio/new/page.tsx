import type { Metadata } from "next";
import { requireAdminPage } from "../../../../../auth/guard";
import { MessageBand } from "../../../../../components/admin/form/message-band";
import { PhotoForm } from "../../../../../components/admin/portfolio/photo-form";
import styles from "../../../../../components/admin/portfolio/portfolio.module.css";
import { adminTranslator } from "../../../../../i18n/admin";
import {
  ContentReadError,
  storedPortfolioFilters,
} from "../../../../../site/content";

const t = adminTranslator();

export const metadata: Metadata = {
  title: t("Metadata.title", { page: t("Portfolio.add") }),
};

// Adding a photo at `/admin/portfolio/new` (F-10 AC-021 to AC-024, AC-038;
// F-31 AC-012; screens 11 to 14 and 19, F-31 screen 07): the photo form,
// empty, with one checkbox for each filter of the stored list. When the list
// cannot be read there is a message and no form.
export default async function NewPhotoPage() {
  const session = await requireAdminPage("/admin/portfolio/new");
  if (session.status !== "admin") return null;
  let filters;
  try {
    filters = await storedPortfolioFilters();
  } catch (error) {
    if (error instanceof ContentReadError) {
      return (
        <div className={styles.message}>
          <MessageBand tone="error">
            {t("PortfolioFilters.unavailable")}
          </MessageBand>
        </div>
      );
    }
    throw error;
  }
  return <PhotoForm filters={filters.map(({ filter }) => filter)} />;
}
