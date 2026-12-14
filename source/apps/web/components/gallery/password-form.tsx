"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import styles from "./gallery.module.css";

type Status =
  | { kind: "idle" }
  | { kind: "busy" }
  | { kind: "empty" }
  | { kind: "wrong"; triesLeft: number | undefined }
  | { kind: "locked"; until: Date; minutes: number }
  | { kind: "unavailable" };

const OPEN_URL = (token: string) =>
  `/api/gallery/${encodeURIComponent(token)}/open`;

// The password form of the client's gallery (F-18 screens 08, 09 and 10; AC-011, AC-013,
// AC-019). The password goes in the body of a POST, never in the address. A right password
// refreshes the page, which then reads the unlock cookie; a wrong one is announced
// (`role="alert"`) with the tries left and the focus returns to the field; after too many
// tries the form is disabled with the time left and the focus moves to the notice.
export function PasswordForm({
  token,
  email,
}: {
  token: string;
  email?: string;
}) {
  const t = useTranslations("Gallery.form");
  const locale = useLocale();
  const router = useRouter();
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const field = useRef<HTMLInputElement>(null);
  const notice = useRef<HTMLDivElement>(null);
  const busy = useRef(false);

  useEffect(() => {
    if (status.kind === "locked") notice.current?.focus();
    else if (
      status.kind === "empty" ||
      status.kind === "wrong" ||
      status.kind === "unavailable"
    )
      field.current?.focus();
  }, [status]);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || status.kind === "locked") return;
    const password = field.current?.value ?? "";
    if (password.trim() === "") {
      setStatus({ kind: "empty" });
      return;
    }
    busy.current = true;
    setStatus({ kind: "busy" });
    try {
      const response = await fetch(OPEN_URL(token), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      }).catch(() => null);
      const answer: unknown = await response?.json().catch(() => null);
      const body =
        typeof answer === "object" && answer !== null
          ? (answer as { triesLeft?: unknown; retryAfterSeconds?: unknown })
          : {};
      if (response === null) setStatus({ kind: "unavailable" });
      else if (response.ok || response.status === 410) router.refresh();
      else if (response.status === 401)
        setStatus({
          kind: "wrong",
          triesLeft:
            typeof body.triesLeft === "number" ? body.triesLeft : undefined,
        });
      else if (response.status === 429) {
        const seconds =
          typeof body.retryAfterSeconds === "number"
            ? Math.max(1, body.retryAfterSeconds)
            : 60;
        setStatus({
          kind: "locked",
          until: new Date(Date.now() + seconds * 1000),
          minutes: Math.ceil(seconds / 60),
        });
      } else setStatus({ kind: "unavailable" });
    } finally {
      busy.current = false;
    }
  }

  const locked = status.kind === "locked";
  const invalid = status.kind === "wrong" || status.kind === "empty";
  const time = locked
    ? new Intl.DateTimeFormat(locale, { timeStyle: "short" }).format(
        status.until,
      )
    : "";
  return (
    <section className={styles.page}>
      <div className={styles.formCard}>
        <h1 className={styles.title}>
          {locked ? t("lockedTitle") : t("title")}
        </h1>
        {!locked && <p className={styles.lead}>{t("intro")}</p>}
        {locked && (
          <div
            ref={notice}
            role="alert"
            tabIndex={-1}
            className={`${styles.banner} ${styles.lockedBanner}`}
          >
            <p className={styles.bannerHead}>
              {t("lockedMinutes", { minutes: status.minutes })}
            </p>
            <p className={styles.bannerText}>{t("lockedWhy")}</p>
          </div>
        )}
        {status.kind === "empty" && (
          <div
            role="alert"
            className={`${styles.banner} ${styles.errorBanner}`}
          >
            <p className={styles.bannerHead}>{t("empty")}</p>
          </div>
        )}
        {status.kind === "wrong" && (
          <div
            role="alert"
            className={`${styles.banner} ${styles.errorBanner}`}
          >
            <p className={styles.bannerHead}>{t("wrong")}</p>
            {status.triesLeft !== undefined && (
              <p className={styles.bannerText}>
                {t("triesLeft", { count: status.triesLeft })}
              </p>
            )}
          </div>
        )}
        {status.kind === "unavailable" && (
          <div
            role="alert"
            className={`${styles.banner} ${styles.errorBanner}`}
          >
            <p className={styles.bannerHead}>{t("unavailable")}</p>
          </div>
        )}
        <form onSubmit={send} className={styles.form} noValidate>
          <div className={styles.field}>
            <label htmlFor="gallery-password" className={styles.label}>
              {t("label")}
            </label>
            <input
              ref={field}
              id="gallery-password"
              name="password"
              type="password"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              className={styles.input}
              disabled={locked}
              aria-invalid={invalid ? true : undefined}
              aria-describedby="gallery-password-hint"
            />
            <p id="gallery-password-hint" className={styles.hint}>
              {t("hint")}
            </p>
          </div>
          <button
            type="submit"
            className={styles.submit}
            disabled={locked || status.kind === "busy"}
          >
            {status.kind === "busy" ? t("submitting") : t("submit")}
          </button>
        </form>
        {email !== undefined ? (
          <p className={styles.help}>
            <a href={`mailto:${email}`} className={styles.helpLink}>
              {locked
                ? t("retryAfter", { time, email })
                : t("noEmail", { email })}
            </a>
          </p>
        ) : (
          locked && (
            <p className={styles.help}>{t("retryAfterNoEmail", { time })}</p>
          )
        )}
      </div>
    </section>
  );
}
