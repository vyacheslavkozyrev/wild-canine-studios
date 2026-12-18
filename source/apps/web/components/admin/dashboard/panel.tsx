import Link from "next/link";
import type { ReactNode } from "react";
import { adminTranslator } from "../../../i18n/admin";
import styles from "./panel.module.css";

// The building blocks of the dashboard panels (F-23 screens 01 and 04). A
// panel takes the result of one read of `readDashboard`: a failed one shows a
// notice with the code only and "Try again", the others are not affected
// (AC-034). Every panel has a heading and a count a screen reader can read
// (AC-037); the texts come from `admin.en.json`.

export type PanelResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: string };

export type TagTone = "neutral" | "warning" | "error";

export interface PanelProps<T> {
  /** Unique on the page; names the heading for the region. */
  readonly id: string;
  readonly title: string;
  readonly result: PanelResult<T>;
  /** The number shown next to the title; omitted for a panel with none. */
  readonly count?: (value: T) => number;
  /** A text figure (money) shown in place of the count; read as it is. */
  readonly figure?: (value: T) => string;
  readonly subline?: string;
  readonly isEmpty?: (value: T) => boolean;
  readonly emptyMessage?: string;
  readonly link?: { readonly href: string; readonly label: string };
  /** Where "Try again" goes: the page itself, which reads everything again. */
  readonly retryHref?: string;
  readonly children: (value: T) => ReactNode;
}

export function Panel<T>({
  id,
  title,
  result,
  count,
  figure,
  subline,
  isEmpty,
  emptyMessage,
  link,
  retryHref = "/admin",
  children,
}: PanelProps<T>) {
  const t = adminTranslator();
  const headingId = `${id}-heading`;
  const shown = result.ok && count !== undefined ? count(result.value) : null;
  const figureText =
    result.ok && figure !== undefined ? figure(result.value) : null;
  return (
    <section className={styles.panel} aria-labelledby={headingId}>
      <div className={styles.header}>
        <h2 className={styles.title} id={headingId}>
          {title}
        </h2>
        {shown === null ? null : (
          <span className={styles.count}>
            <span aria-hidden="true">{shown}</span>
            <span className={styles.visuallyHidden}>
              {t("Dashboard.panel.count", { count: shown })}
            </span>
          </span>
        )}
        {figureText === null ? null : (
          <span className={styles.count}>{figureText}</span>
        )}
      </div>
      {subline === undefined ? null : (
        <p className={styles.subline}>{subline}</p>
      )}
      {result.ok ? (
        isEmpty?.(result.value) === true ? (
          <p className={styles.empty}>{emptyMessage}</p>
        ) : (
          children(result.value)
        )
      ) : (
        <div className={styles.notice} role="alert">
          <p>{t("Dashboard.panel.error", { code: result.error })}</p>
          <Link className={styles.retry} href={retryHref}>
            {t("Dashboard.panel.retry")}
          </Link>
        </div>
      )}
      {link === undefined ? null : (
        <Link className={styles.link} href={link.href}>
          {t("Dashboard.panel.link", { target: link.label })}
        </Link>
      )}
    </section>
  );
}

export function PanelRows({ children }: { readonly children: ReactNode }) {
  return <ul className={styles.rows}>{children}</ul>;
}

export interface PanelRowProps {
  /** The booking or Photos page of the row; the client name is the link. */
  readonly href: string;
  readonly name: string;
  readonly subline?: string;
  /** A status as text, never colour alone. */
  readonly tag?: string;
  readonly tone?: TagTone;
}

export function PanelRow({
  href,
  name,
  subline,
  tag,
  tone = "neutral",
}: PanelRowProps) {
  return (
    <li className={styles.row}>
      <div className={styles.rowText}>
        <Link className={styles.name} href={href}>
          {name}
        </Link>
        {subline === undefined ? null : (
          <span className={styles.rowSubline}>{subline}</span>
        )}
      </div>
      {tag === undefined ? null : (
        <span className={styles.tag} data-tone={tone}>
          {tag}
        </span>
      )}
    </li>
  );
}

/** The "and N more" line under a list cut at the row limit; none when 0. */
export function MoreLine({ count }: { readonly count: number }) {
  const t = adminTranslator();
  return count > 0 ? (
    <p className={styles.more}>{t("Dashboard.panel.more", { count })}</p>
  ) : null;
}
