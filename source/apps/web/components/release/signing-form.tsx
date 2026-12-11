"use client";

import {
  RELEASE_CHOICES,
  type PartnerSharing,
  type ReleaseChoice,
} from "@wcs/core";
import { useFormatter, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import bookingStyles from "../book/booking-form.module.css";
import { errorProps, FieldError, type FieldErrors } from "../book/field-error";
import { ReleaseTextDialog } from "../book/release-text-dialog";
import releaseStyles from "../book/release-section.module.css";
import { SigningNotice } from "./signing-notice";
import { SigningThanks } from "./signing-thanks";
import styles from "./signing.module.css";

// The signing page of another adult (F-15 AC-018 to AC-023, AC-043; screens
// 10 to 12): the booking's service and sessions, the four choices with none
// chosen, the optional partner box, the typed name and the consent box. It
// posts to `/api/release/<token>`; the token is only in that address and is
// never logged. A refused field shows its message beside it, a replaced text
// a banner, a link that closed meanwhile the one "no longer works" page.

const SIGNING_PATH = "/api/release";
const NAME_MAX = 100;
const PARTNER_MAX = 200;

export interface SigningFormProps {
  readonly token: string;
  readonly clientFirstName: string;
  readonly serviceName: string;
  /** `YYYY-MM-DD`, oldest first; none for a holiday slot. */
  readonly sessionDates: readonly string[];
  readonly release: {
    readonly version: string;
    readonly title: string;
    readonly body: string;
  };
  readonly email: string;
}

type Status =
  | "idle"
  | "sending"
  | "refused"
  | "texts_changed"
  | "failed"
  | "rate_limited"
  | "closed"
  | "signed";

interface Signed {
  readonly choice: ReleaseChoice;
  readonly partnerSharing: PartnerSharing;
}

/** The field a refused path belongs to. */
function fieldOf(path: unknown): string | undefined {
  if (!Array.isArray(path)) return undefined;
  const [head, second] = path as unknown[];
  if (head === "choice") return "choice";
  if (head === "partnerSharing") {
    return second === "partnerName" ? "partnerName" : "partner";
  }
  return head === "fullName" || head === "consent" ? head : undefined;
}

export function SigningForm({
  token,
  clientFirstName,
  serviceName,
  sessionDates,
  release,
  email,
}: SigningFormProps) {
  const t = useTranslations("Signing");
  const tRelease = useTranslations("Booking.release");
  const tForm = useTranslations("Booking");
  const format = useFormatter();
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const busy = useRef(false);
  const opener = useRef<HTMLElement | null>(null);
  const [choice, setChoice] = useState<ReleaseChoice | "">("");
  const [share, setShare] = useState(false);
  const [partnerName, setPartnerName] = useState("");
  const [fullName, setFullName] = useState("");
  const [consent, setConsent] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [focus, setFocus] = useState<{ name: string } | null>(null);
  const [reading, setReading] = useState(false);
  const [signed, setSigned] = useState<Signed | null>(null);

  // A layout effect, so the focus lands in the same commit as the messages.
  useLayoutEffect(() => {
    if (focus === null) return;
    form.current?.querySelector<HTMLElement>(`[name="${focus.name}"]`)?.focus();
  }, [focus]);

  if (status === "closed") return <SigningNotice kind="closed" email={email} />;
  if (status === "signed" && signed !== null) {
    return (
      <SigningThanks
        name={fullName.trim()}
        choice={signed.choice}
        partnerSharing={signed.partnerSharing}
        email={email}
      />
    );
  }

  const mark = <span aria-hidden="true">{tForm("requiredMark")}</span>;
  const sending = status === "sending";
  const dates = sessionDates.map((date) => {
    const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
    return format.dateTime(new Date(Date.UTC(year, month - 1, day)), {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
  });

  async function send(): Promise<void> {
    if (busy.current) return;
    busy.current = true;
    setStatus("sending");
    setErrors({});
    try {
      const response = await fetch(
        `${SIGNING_PATH}/${encodeURIComponent(token)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          referrerPolicy: "no-referrer",
          credentials: "omit",
          body: JSON.stringify({
            ...(choice !== "" && { choice }),
            partnerSharing: share
              ? { share: true, partnerName }
              : { share: false },
            fullName,
            consent,
            textVersion: release.version,
          }),
        },
      ).catch(() => null);
      const answer: unknown = await response?.json().catch(() => null);
      const body =
        typeof answer === "object" && answer !== null
          ? (answer as Record<string, unknown>)
          : {};
      if (response === null) setStatus("failed");
      else if (response.ok) {
        setSigned({
          choice: body.choice as ReleaseChoice,
          partnerSharing: body.partnerSharing as PartnerSharing,
        });
        setStatus("signed");
      } else if (response.status === 410) setStatus("closed");
      else if (response.status === 429) setStatus("rate_limited");
      else if (response.status === 409) {
        // The page is read again, so the next signing names the new text.
        setStatus("texts_changed");
        setConsent(false);
        router.refresh();
      } else if (response.status === 400) {
        const field = fieldOf(body.path);
        setStatus("refused");
        if (field !== undefined) {
          const key = field === "partner" ? "partnerName" : field;
          setErrors({ [key]: t(`errors.${key}`) });
          setFocus({
            name:
              key === "choice"
                ? "releaseChoice"
                : key === "fullName"
                  ? "signatureName"
                  : key === "consent"
                    ? "signatureConsent"
                    : "partnerName",
          });
        }
      } else setStatus("failed");
    } finally {
      busy.current = false;
    }
  }

  const close = () => {
    setReading(false);
    opener.current?.focus();
  };

  return (
    <section className={styles.page} aria-labelledby="signing-title">
      <h1 id="signing-title" className={styles.title}>
        {t("title")}
      </h1>
      <p className={styles.text}>
        {t("intro", { name: clientFirstName, service: serviceName })}
      </p>
      {dates.length > 0 ? (
        <p className={styles.session}>
          {t("session", {
            dates: format.list(dates, { type: "disjunction" }),
          })}
        </p>
      ) : null}
      {status === "texts_changed" ? (
        <p role="alert" className={bookingStyles.banner}>
          <span aria-hidden="true">⚠ </span>
          {t("textsChanged")}
        </p>
      ) : null}
      <form
        ref={form}
        className={styles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <fieldset className={bookingStyles.group}>
          <legend className={bookingStyles.legend}>
            {tRelease("choiceLegend")} {mark}
          </legend>
          <FieldError errors={errors} name="choice" />
          <div className={releaseStyles.choices}>
            {RELEASE_CHOICES.map((value: ReleaseChoice) => (
              <label key={value} className={releaseStyles.choice}>
                <input
                  type="radio"
                  name="releaseChoice"
                  value={value}
                  checked={choice === value}
                  required
                  {...errorProps(errors, "choice")}
                  className={bookingStyles.radio}
                  onChange={() => setChoice(value)}
                />
                <span className={releaseStyles.choiceText}>
                  <span className={releaseStyles.choiceTitle}>
                    {tRelease(`choices.${value}.title`)}
                  </span>
                  <span className={releaseStyles.choiceDescription}>
                    {tRelease(`choices.${value}.description`)}
                  </span>
                </span>
              </label>
            ))}
          </div>
          <button
            type="button"
            className={releaseStyles.textLink}
            onClick={(event) => {
              opener.current = event.currentTarget;
              setReading(true);
            }}
          >
            {tRelease("readRelease")}{" "}
            {tRelease("versionTag", { version: release.version })}
          </button>
        </fieldset>

        <label className={bookingStyles.consent}>
          <input
            type="checkbox"
            name="partnerShare"
            checked={share}
            className={bookingStyles.checkbox}
            onChange={(event) => {
              setShare(event.target.checked);
              if (!event.target.checked) setPartnerName("");
            }}
          />
          <span>{tRelease("partnerLabel")}</span>
        </label>
        {share ? (
          <label className={bookingStyles.field}>
            <span className={bookingStyles.label}>
              {tRelease("partnerNameLabel")} {mark}
            </span>
            <input
              type="text"
              name="partnerName"
              value={partnerName}
              maxLength={PARTNER_MAX}
              required
              {...errorProps(errors, "partnerName")}
              className={bookingStyles.input}
              onChange={(event) => setPartnerName(event.target.value)}
            />
            <FieldError errors={errors} name="partnerName" />
          </label>
        ) : null}

        <label className={bookingStyles.field}>
          <span className={bookingStyles.label}>
            {tRelease("signatureLabel")} {mark}
          </span>
          <input
            type="text"
            name="signatureName"
            value={fullName}
            maxLength={NAME_MAX}
            required
            autoComplete="off"
            {...errorProps(errors, "fullName")}
            className={bookingStyles.input}
            onChange={(event) => setFullName(event.target.value)}
          />
          <FieldError errors={errors} name="fullName" />
        </label>
        <label className={bookingStyles.consent}>
          <input
            type="checkbox"
            name="signatureConsent"
            checked={consent}
            required
            {...errorProps(errors, "consent")}
            className={bookingStyles.checkbox}
            onChange={(event) => setConsent(event.target.checked)}
          />
          <span>
            {t("consentLabel")} {mark}
          </span>
        </label>
        <FieldError errors={errors} name="consent" />

        {status === "refused" ? (
          <p role="alert" className={bookingStyles.banner}>
            <span aria-hidden="true">⚠ </span>
            {t("errors.summary")}
          </p>
        ) : null}
        {status === "failed" || status === "rate_limited" ? (
          <div role="alert" className={bookingStyles.banner}>
            <p className={bookingStyles.bannerTitle}>
              <span aria-hidden="true">⚠ </span>
              {status === "failed" ? t("failedTitle") : t("rateLimitTitle")}
            </p>
            <p className={bookingStyles.bannerText}>
              {status === "failed" ? t("failedText") : t("rateLimitText")}
            </p>
          </div>
        ) : null}
        <div className={bookingStyles.actions}>
          <button
            type="submit"
            className={bookingStyles.send}
            disabled={sending}
          >
            {sending ? t("sending") : t("send")}
          </button>
        </div>
      </form>
      {reading ? (
        <ReleaseTextDialog
          title={release.title}
          version={release.version}
          body={release.body}
          onClose={close}
        />
      ) : null}
    </section>
  );
}
