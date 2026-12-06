import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./form.module.css";

// The footer of an admin page (F-08 legend "Footer of a page"): a line, the
// Back link (its text with "←") at the left edge, the actions at the right.
export function FormFooter(props: {
  backHref: string;
  backLabel: string;
  children: ReactNode;
}) {
  return (
    <div className={styles.footer}>
      <Link className={styles.back} href={props.backHref}>
        {props.backLabel}
      </Link>
      <div className={styles.actions}>{props.children}</div>
    </div>
  );
}
