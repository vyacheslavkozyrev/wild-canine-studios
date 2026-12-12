import type { BookingStatus } from "@wcs/core";
import { adminTranslator } from "../../../i18n/admin";
import styles from "./bookings.module.css";

// Awaiting a decision or a payment is amber, a live booking green, a booking
// the studio or the client ended red, an expired or closed one grey; the
// deposit wait keeps the base info colour.
const TONES: Partial<Record<BookingStatus, string>> = {
  requested: styles.toneWaiting,
  confirmed: styles.toneActive,
  in_editing: styles.toneActive,
  gallery_open: styles.toneActive,
  delivered: styles.toneActive,
  declined: styles.toneEnded,
  cancelled_by_client: styles.toneEnded,
  cancelled_by_studio: styles.toneEnded,
  expired: styles.toneClosed,
  closed: styles.toneClosed,
};

export function StatusTag({ status }: { readonly status: BookingStatus }) {
  const t = adminTranslator();
  const tone = TONES[status];
  return (
    <span className={tone ? `${styles.tag} ${tone}` : styles.tag}>
      {t(`Bookings.status.${status}`)}
    </span>
  );
}
