import type { ReactNode } from "react";
import styles from "./form.module.css";
import { LeaveLink } from "./unsaved-changes";

// The footer of an admin page (F-08 legend "Footer of a page"): a line, the
// Back link (its text with "←") at the left edge, the actions at the right.
// Back asks before leaving unsaved edits (AC-050). An `aside` action
// ("Discard draft") sits right of Back on desktop and under the actions on a
// phone, Back last (screens 16, 20).
export function FormFooter(props: {
  backHref: string;
  backLabel: string;
  aside?: ReactNode;
  /** The actions are full-width rows on a phone, Back after them (F-09 screen 09). */
  stacked?: boolean;
  children?: ReactNode;
}) {
  return (
    <div
      className={`${styles.footer} ${props.aside ? styles.withAside : ""} ${props.stacked ? styles.stacked : ""}`}
    >
      <LeaveLink className={styles.back} href={props.backHref}>
        {props.backLabel}
      </LeaveLink>
      {props.aside}
      <div className={styles.actions}>{props.children}</div>
    </div>
  );
}
