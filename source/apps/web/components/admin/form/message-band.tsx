import type { ReactNode } from "react";
import styles from "./form.module.css";

// A message band of the admin pages (F-08 legend "Controls"); an error is
// announced at once.
export function MessageBand({
  tone,
  children,
}: {
  tone: "success" | "error" | "info";
  children: ReactNode;
}) {
  return (
    <p
      className={`${styles.band} ${styles[tone]}`}
      role={tone === "error" ? "alert" : "status"}
    >
      <span className={styles.icon} aria-hidden="true" />
      {children}
    </p>
  );
}
