import type { ReactNode } from "react";
import styles from "./form.module.css";
import { LeaveLink } from "./unsaved-changes";

// The footer of an admin page (F-08 legend "Footer of a page"): a line, the
// Back link (its text with "←") at the left edge, the actions at the right.
// Back asks before leaving unsaved edits (AC-050).
export function FormFooter(props: {
  backHref: string;
  backLabel: string;
  children?: ReactNode;
}) {
  return (
    <div className={styles.footer}>
      <LeaveLink className={styles.back} href={props.backHref}>
        {props.backLabel}
      </LeaveLink>
      <div className={styles.actions}>{props.children}</div>
    </div>
  );
}
