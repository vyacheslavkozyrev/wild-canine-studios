import { useTranslations } from "next-intl";
import styles from "./pay-notice.module.css";

export type PayNoticeKind =
  | "expired"
  | "paid"
  | "not_found"
  | "unavailable"
  | "not_configured"
  | "done"
  | "cancelled";

// A state of the pay page, in words only (F-16 AC-013, AC-039). It shows the
// first name and the service name and nothing else of the booking.
export function PayNotice({
  kind,
  firstName = "",
  serviceName = "",
}: {
  kind: PayNoticeKind;
  firstName?: string;
  serviceName?: string;
}) {
  const t = useTranslations("Pay.states");
  return (
    <section className={styles.notice}>
      <h1 className={styles.title}>{t(`${kind}.title`)}</h1>
      <p>{t(`${kind}.text`, { name: firstName, service: serviceName })}</p>
    </section>
  );
}
