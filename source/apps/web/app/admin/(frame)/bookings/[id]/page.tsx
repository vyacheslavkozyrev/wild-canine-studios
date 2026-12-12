import { paymentGatewayFromEnv } from "@wcs/server";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdminPage } from "../../../../../auth/guard";
import { MessageBand } from "../../../../../components/admin/form/message-band";
import styles from "../../../../../components/admin/bookings/bookings.module.css";
import { RequestPage } from "../../../../../components/admin/bookings/request-page";
import { adminTranslator } from "../../../../../i18n/admin";
import {
  BookingReadError,
  storedBookingDetail,
} from "../../../../../site/admin-bookings";

interface RequestProps {
  params: Promise<{ id: string }>;
}

const t = adminTranslator();

// The title is the section's, never the client's name (F-15 AC-034).
export const metadata: Metadata = {
  title: t("Metadata.title", { page: t("Sections.requests") }),
};

// One request at `/admin/bookings/<id>` (F-15 AC-030 to AC-032; screen 15),
// read fresh; an unknown id answers 404 after the guard.
export default async function RequestDetailPage({ params }: RequestProps) {
  const { id } = await params;
  const session = await requireAdminPage(
    `/admin/bookings/${encodeURIComponent(id)}`,
  );
  if (session.status !== "admin") return null;
  let detail: Awaited<ReturnType<typeof storedBookingDetail>>;
  try {
    detail = await storedBookingDetail(id);
  } catch (error) {
    if (!(error instanceof BookingReadError)) throw error;
    return (
      <>
        <h1 className={styles.title}>{t("Sections.requests")}</h1>
        <div className={styles.message}>
          <MessageBand tone="error">{t("Bookings.unavailableOne")}</MessageBand>
        </div>
      </>
    );
  }
  if (detail === null) notFound();
  return (
    <RequestPage
      detail={detail}
      now={new Date().toISOString()}
      paymentsConfigured={paymentGatewayFromEnv().configured}
    />
  );
}
