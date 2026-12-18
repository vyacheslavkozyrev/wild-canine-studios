"use client";

import { useTranslations } from "next-intl";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { REVIEW_NAME_MAX, REVIEW_TEXT_MAX, REVIEW_TEXT_MIN } from "@wcs/core";
import { Link } from "../../i18n/navigation";
import { ReviewNotice, type ReviewNoticeKind } from "./review-notice";
import { StarInput } from "./star-input";
import styles from "./review.module.css";

type Field = "shownName" | "rating" | "text" | "adultConfirmed";
const FIELDS: readonly Field[] = [
  "shownName",
  "rating",
  "text",
  "adultConfirmed",
];

type Status =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "fields"; errors: Partial<Record<Field, string>> }
  | { kind: "limited"; seconds: number }
  | { kind: "unavailable" }
  | { kind: "done"; notice: ReviewNoticeKind };

const SUBMIT_URL = (token: string) =>
  `/api/review/${encodeURIComponent(token)}`;

const isField = (value: unknown): value is Field =>
  FIELDS.some((field) => field === value);

// The review form (F-22 screens 01, 02, 03 and 07; AC-008, AC-012, AC-016, AC-017, AC-018,
// AC-021). It posts to `POST /api/review/<token>` with the hidden honeypot `website` and the
// signed `formOpened` value. A refused field is named under it with a text chosen by the
// error code, and everything typed is kept. After too many tries Send is off with the time
// to wait. An answer without a form (received, closed, not valid) replaces the form with the
// page of that state.
export function ReviewForm({
  token,
  formOpened,
  language,
}: {
  token: string;
  formOpened: string;
  language: "en" | "es";
}) {
  const t = useTranslations("Review.form");
  const ids = useId();
  const [shownName, setShownName] = useState("");
  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  const [receivedDiscountOrGift, setDiscount] = useState(false);
  const [connectedToBusiness, setConnected] = useState(false);
  const [adultConfirmed, setAdult] = useState(false);
  const [website, setWebsite] = useState("");
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const summary = useRef<HTMLDivElement>(null);
  const busy = useRef(false);

  useEffect(() => {
    if (status.kind === "fields" || status.kind === "limited")
      summary.current?.focus();
  }, [status]);

  // The wait ends by itself: Send is on again when the time has passed.
  useEffect(() => {
    if (status.kind !== "limited") return;
    const timer = setTimeout(
      () => setStatus({ kind: "idle" }),
      status.seconds * 1000,
    );
    return () => clearTimeout(timer);
  }, [status]);

  if (status.kind === "done") return <ReviewNotice kind={status.notice} />;

  const errors = status.kind === "fields" ? status.errors : {};
  const errorCount = Object.keys(errors).length;
  const limited = status.kind === "limited";
  const sending = status.kind === "sending";
  const minutes = limited ? Math.max(1, Math.ceil(status.seconds / 60)) : 0;
  const id = (name: string) => `${ids}-${name}`;
  const describedBy = (field: Field, extra?: string) =>
    [errors[field] === undefined ? undefined : id(`${field}-error`), extra]
      .filter((part) => part !== undefined)
      .join(" ") || undefined;
  const fieldError = (field: Field) => {
    const code = errors[field];
    if (code === undefined) return null;
    const key = `errors.${field}.${code}`;
    return (
      <p id={id(`${field}-error`)} className={styles.fieldError}>
        {t.has(key) ? t(key) : t(`errors.${field}.invalid`)}
      </p>
    );
  };

  // The same limits as `core`, so one empty or short submit marks every failing field at
  // once (screen 02). The server stays the authority and answers the first refusal it finds.
  function precheck(): Partial<Record<Field, string>> {
    const found: Partial<Record<Field, string>> = {};
    const name = shownName.trim().length;
    if (name === 0) found.shownName = "required";
    else if (name > REVIEW_NAME_MAX) found.shownName = "too_long";
    if (rating < 1 || rating > 5) found.rating = "invalid_rating";
    const length = text.trim().length;
    if (length === 0) found.text = "required";
    else if (length < REVIEW_TEXT_MIN) found.text = "too_short";
    else if (length > REVIEW_TEXT_MAX) found.text = "too_long";
    if (!adultConfirmed) found.adultConfirmed = "age_not_confirmed";
    return found;
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || limited) return;
    const found = precheck();
    if (Object.keys(found).length > 0) {
      setStatus({ kind: "fields", errors: found });
      return;
    }
    busy.current = true;
    setStatus({ kind: "sending" });
    try {
      const response = await fetch(SUBMIT_URL(token), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rating,
          text,
          shownName,
          disclosures: { receivedDiscountOrGift, connectedToBusiness },
          language,
          adultConfirmed,
          formOpened,
          website,
        }),
      }).catch(() => null);
      const answer: unknown = await response?.json().catch(() => null);
      const body =
        typeof answer === "object" && answer !== null
          ? (answer as {
              code?: unknown;
              path?: unknown;
              retryAfterSeconds?: unknown;
            })
          : {};
      if (response === null) setStatus({ kind: "unavailable" });
      else if (response.ok) setStatus({ kind: "done", notice: "received" });
      else if (response.status === 404)
        setStatus({ kind: "done", notice: "invalid" });
      else if (response.status === 409)
        setStatus({ kind: "done", notice: "closed" });
      else if (response.status === 429) {
        const header = Number(response.headers.get("Retry-After"));
        const seconds =
          typeof body.retryAfterSeconds === "number"
            ? body.retryAfterSeconds
            : header > 0
              ? header
              : 900;
        setStatus({ kind: "limited", seconds });
      } else if (response.status === 400) {
        const first: unknown = Array.isArray(body.path)
          ? body.path[0]
          : undefined;
        const field: Field = isField(first) ? first : "text";
        const code = typeof body.code === "string" ? body.code : "invalid";
        setStatus({
          kind: "fields",
          errors: isField(first) ? { [field]: code } : {},
        });
      } else setStatus({ kind: "unavailable" });
    } finally {
      busy.current = false;
    }
  }

  const bound =
    (set: (value: string) => void) =>
    (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      set(event.target.value);
  const checked =
    (set: (value: boolean) => void) => (event: ChangeEvent<HTMLInputElement>) =>
      set(event.target.checked);

  return (
    <section className={styles.formPage}>
      <h1 className={styles.formTitle}>{t("title")}</h1>
      <p className={styles.formLead}>{t("lead")}</p>
      <div className={styles.formLayout}>
        <form className={styles.formCard} onSubmit={send} noValidate>
          <h2 className={styles.formHeading}>{t("heading")}</h2>
          <div
            ref={summary}
            tabIndex={-1}
            role={status.kind === "idle" ? undefined : "alert"}
            className={styles.summaryHolder}
          >
            {status.kind === "fields" && (
              <p className={styles.errorBanner}>
                {errorCount > 0
                  ? t("errors.summary", { count: errorCount })
                  : t("errors.generic")}
              </p>
            )}
            {limited && (
              <p className={styles.noticeBanner}>{t("limited", { minutes })}</p>
            )}
            {status.kind === "unavailable" && (
              <p className={styles.errorBanner}>{t("unavailable")}</p>
            )}
          </div>

          <div className={styles.field}>
            <label htmlFor={id("name")} className={styles.label}>
              {t("name")}
            </label>
            <input
              id={id("name")}
              name="shownName"
              type="text"
              autoComplete="name"
              maxLength={REVIEW_NAME_MAX * 2}
              className={styles.input}
              value={shownName}
              onChange={bound(setShownName)}
              aria-required="true"
              aria-invalid={errors.shownName === undefined ? undefined : "true"}
              aria-describedby={describedBy("shownName")}
            />
            {fieldError("shownName")}
          </div>

          <fieldset className={styles.field}>
            <legend className={styles.label}>{t("rating")}</legend>
            <StarInput
              value={rating}
              onChange={setRating}
              describedBy={describedBy("rating")}
            />
            {fieldError("rating")}
          </fieldset>

          <div className={styles.field}>
            <label htmlFor={id("text")} className={styles.label}>
              {t("text")}
            </label>
            <textarea
              id={id("text")}
              name="text"
              rows={4}
              placeholder={t("textHint")}
              className={`${styles.input} ${styles.textarea}`}
              value={text}
              onChange={bound(setText)}
              aria-required="true"
              aria-invalid={errors.text === undefined ? undefined : "true"}
              aria-describedby={describedBy("text", id("count"))}
            />
            <p id={id("count")} className={styles.counter}>
              {t("counter", { count: text.length, max: REVIEW_TEXT_MAX })}
            </p>
            {fieldError("text")}
          </div>

          <div className={styles.checks}>
            <label className={styles.check}>
              <input
                type="checkbox"
                checked={receivedDiscountOrGift}
                onChange={checked(setDiscount)}
              />
              <span>{t("discount")}</span>
            </label>
            <label className={styles.check}>
              <input
                type="checkbox"
                checked={connectedToBusiness}
                onChange={checked(setConnected)}
              />
              <span>{t("connected")}</span>
            </label>
            <div className={styles.field}>
              <label className={styles.check}>
                <input
                  type="checkbox"
                  checked={adultConfirmed}
                  onChange={checked(setAdult)}
                  aria-required="true"
                  aria-invalid={
                    errors.adultConfirmed === undefined ? undefined : "true"
                  }
                  aria-describedby={describedBy("adultConfirmed")}
                />
                <span>{t("adult")}</span>
              </label>
              {fieldError("adultConfirmed")}
            </div>
          </div>
          <p className={styles.hint}>{t("noDependence")}</p>

          <div className={styles.honeypot} aria-hidden="true">
            <label>
              {t("honeypot")}
              <input
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                value={website}
                onChange={bound(setWebsite)}
              />
            </label>
          </div>
          <input type="hidden" name="formOpened" value={formOpened} />

          <div className={styles.submitRow}>
            <button
              type="submit"
              className={styles.submit}
              disabled={limited || sending}
              aria-describedby={limited ? id("limited") : undefined}
            >
              {sending ? t("sending") : t("send")}
            </button>
            {limited && (
              <p id={id("limited")} className={styles.reason}>
                {t("limitedReason", { minutes })}
              </p>
            )}
          </div>
          <Link href="/policies/reviews" className={styles.policyLink}>
            {t("policyLink")}
          </Link>
        </form>

        <aside className={styles.sideCard}>
          <h2 className={styles.sideTitle}>{t("side.title")}</h2>
          <p>{t("side.publish")}</p>
          <p>{t("side.remove")}</p>
          <p>{t("side.discount")}</p>
          <Link href="/policies/reviews" className={styles.policyLink}>
            {t("policyLink")}
          </Link>
        </aside>
      </div>
    </section>
  );
}
