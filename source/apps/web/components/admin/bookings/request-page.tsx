import type { PartnerSharing, ReleaseChoice } from "@wcs/core";
import type { BookingDetail, SignerView } from "@wcs/server";
import Link from "next/link";
import { adminTranslator } from "../../../i18n/admin";
import {
  formatAdminAgreedTime,
  formatAdminDateTime,
  formatAdminInstantFull,
  formatAdminDay,
  formatAdminInstantDay,
  formatAdminDate,
  formatSlotTime,
} from "../../../site/format";
import styles from "./bookings.module.css";
import { StatusTag } from "./status-tag";
import { ReleaseChangeForm } from "./release-change-form";
import { ResendCopyButton, ResendLinkButton } from "./resend-buttons";
import { ActionArea, Notices, PaymentsTable, termsLine } from "./request-state";

// One request (F-15 AC-030, AC-031, AC-032, screen 15): the details, then each
// required signer with signed or missing, the choice in force, the versions
// and the copy, then the changes received in writing. The actions (F-15
// AC-033: resend a link or a copy; AC-035: record a change) are the client
// components beside it.

type Translator = ReturnType<typeof adminTranslator>;

/** A choice as shown, with the partner it is shared with. */
function choiceText(
  t: Translator,
  choice: ReleaseChoice,
  partner: PartnerSharing,
  previous?: PartnerSharing,
): string {
  const parts: string[] = [t(`Bookings.choice.${choice}`)];
  if (partner.share) {
    parts.push(t("Bookings.partner.shared", { name: partner.partnerName }));
  } else if (previous?.share === true) {
    parts.push(t("Bookings.partner.withdrawn"));
  }
  return parts.join(" · ");
}

function Signer({
  t,
  signer,
  childNames,
  copyLinks,
  bookingId,
}: {
  t: Translator;
  signer: SignerView;
  bookingId: string;
  childNames: readonly string[];
  copyLinks: BookingDetail["copyLinks"];
}) {
  const { release } = signer;
  const role =
    signer.role === "parent_or_guardian" && childNames.length > 0
      ? t("Bookings.signer.roleChild", { children: childNames.join(", ") })
      : t(`Bookings.signer.role.${signer.role}`);
  return (
    <li className={styles.signer}>
      <div className={styles.signerHead}>
        <h2 className={styles.signerName}>{signer.name}</h2>
        <p className={styles.signerLine}>
          {t("Bookings.signer.line", { role, email: signer.email })}
        </p>
      </div>
      {release === undefined ? (
        <div className={styles.signerBody}>
          <p className={styles.missing}>{t("Bookings.signer.missing")}</p>
          <p>
            <span className={styles.label}>{t("Bookings.signer.link")}</span>{" "}
            {signer.linkSentAt === undefined
              ? t("Bookings.signer.linkNotSent")
              : t("Bookings.signer.linkSent", {
                  date: formatAdminDateTime(signer.linkSentAt),
                })}
          </p>
          {signer.adultIndex === undefined ? null : (
            <ResendLinkButton
              bookingId={bookingId}
              adultIndex={signer.adultIndex}
              name={signer.name}
              email={signer.email}
            />
          )}
        </div>
      ) : (
        <div className={styles.signerBody}>
          <p className={styles.signed}>
            {t("Bookings.signer.signed", {
              date: formatAdminDateTime(release.signedAt),
            })}
          </p>
          <p>
            <span className={styles.label}>
              {t("Bookings.signer.choiceInForce")}
            </span>{" "}
            {choiceText(t, release.choice, release.partnerSharing)}
          </p>
          <p className={styles.muted}>
            {t("Bookings.signer.versions", {
              release: release.releaseTextVersion,
              rules: release.rulesTextVersion,
            })}
          </p>
          <CopyState t={t} signer={signer} copyLinks={copyLinks} />
          <ResendCopyButton
            bookingId={bookingId}
            releaseId={release.id}
            name={signer.name}
            copySent={release.copySent}
          />
        </div>
      )}
    </li>
  );
}

function CopyState({
  t,
  signer,
  copyLinks,
}: {
  t: Translator;
  signer: SignerView;
  copyLinks: BookingDetail["copyLinks"];
}) {
  const { release } = signer;
  if (release === undefined) return null;
  const hasPdf = copyLinks[release.id] !== undefined;
  return (
    <p className={styles.copy}>
      <span className={release.copySent ? styles.sent : styles.pending}>
        {release.copySent && release.copySentAt !== undefined
          ? t("Bookings.signer.copySent", {
              date: formatAdminDateTime(release.copySentAt),
            })
          : t("Bookings.signer.copyPending")}
      </span>{" "}
      {hasPdf ? (
        <a
          className={styles.pdf}
          href={`/api/admin/agreements/${encodeURIComponent(release.id)}.pdf`}
        >
          {t("Bookings.signer.openCopy")}
        </a>
      ) : (
        <span className={styles.muted}>{t("Bookings.signer.pdfNotMade")}</span>
      )}
    </p>
  );
}

/** The history of written changes of every signer, oldest first. */
function changeLines(t: Translator, signers: readonly SignerView[]) {
  const lines: { key: string; text: string; recorded: string; at: number }[] =
    [];
  for (const signer of signers) {
    const { release } = signer;
    if (release === undefined) continue;
    let before = {
      choice: release.signedChoice,
      partnerSharing: release.signedPartnerSharing,
    };
    for (const change of release.changes) {
      lines.push({
        key: `${release.id}-${change.recordedAt}`,
        text: t("Bookings.changes.line", {
          name: signer.name,
          from: choiceText(t, before.choice, before.partnerSharing),
          to: choiceText(
            t,
            change.choice,
            change.partnerSharing,
            before.partnerSharing,
          ),
          received: formatAdminDay(change.receivedOn),
        }),
        recorded: t("Bookings.changes.recorded", {
          date: formatAdminInstantDay(change.recordedAt),
        }),
        at: Date.parse(change.recordedAt),
      });
      before = change;
    }
  }
  return lines.sort((a, b) => a.at - b.at);
}

export function RequestPage({
  detail,
  now = new Date().toISOString(),
  paymentsConfigured = true,
}: {
  detail: BookingDetail;
  /** The instant of the read; the approve deadline counts from it. */
  now?: string;
  paymentsConfigured?: boolean;
}) {
  const t = adminTranslator();
  const { booking, signers, copyLinks } = detail;
  const signedRelease = signers.find((s) => s.release !== undefined)?.release;
  const changes = changeLines(t, signers);
  const rows: [string, string][] = [];
  if (booking.agreedTime !== undefined) {
    rows.push([
      t("Bookings.detail.agreedTime"),
      formatAdminInstantFull(booking.agreedTime),
    ]);
  }
  if (booking.holidaySlot !== undefined) {
    rows.push([
      t("Bookings.detail.heldSlot"),
      t("Bookings.holidaySlot", {
        date: formatAdminDate(booking.holidaySlot.date),
        time: formatSlotTime(booking.holidaySlot.startTime),
      }),
    ]);
  }
  if (booking.preferredChoices.length > 0) {
    rows.push([
      t("Bookings.detail.preferredTimes"),
      booking.preferredChoices
        .map(
          (choice) =>
            `${formatAdminDate(choice.date)} · ${t(`Bookings.bands.${choice.band}`)}`,
        )
        .join("; "),
    ]);
  }
  rows.push(
    [t("Bookings.detail.location"), booking.location],
    [
      t("Bookings.detail.contact"),
      t("Bookings.detail.contactLine", {
        email: booking.client.email,
        phone: booking.client.phone,
      }),
    ],
    [
      t("Bookings.detail.pets"),
      booking.pets
        .map((pet) =>
          t("Bookings.detail.petAge", {
            name: pet.name,
            breed: pet.breed,
            age: pet.age,
          }),
        )
        .join("; "),
    ],
  );
  if (booking.childrenFirstNames.length > 0) {
    rows.push([
      t("Bookings.detail.children"),
      booking.childrenFirstNames.join(", "),
    ]);
  }
  if (booking.concerns !== undefined) {
    rows.push([t("Bookings.detail.concerns"), booking.concerns]);
  }
  if (booking.notes !== undefined) {
    rows.push([t("Bookings.detail.notes"), booking.notes]);
  }
  const summary = detail.releaseSummary;
  return (
    <>
      <nav aria-label={t("Bookings.breadcrumb")} className={styles.breadcrumb}>
        <Link href="/admin/bookings">{t("Bookings.back")}</Link>
      </nav>
      <div className={styles.nameLine}>
        <h1 className={styles.title}>
          {t("Bookings.detail.title", {
            client: booking.client.name,
            service: booking.serviceName,
          })}
        </h1>
        <StatusTag status={booking.status} />
        <span className={styles.muted}>
          {booking.agreedTime === undefined
            ? t("Bookings.detail.received", {
                date: formatAdminDateTime(booking.createdAt),
              })
            : t("Bookings.detail.agreed", {
                date: formatAdminAgreedTime(booking.agreedTime),
              })}
        </span>
      </div>
      <p className={styles.photosLink}>
        <Link href={`/admin/bookings/${encodeURIComponent(booking.id)}/photos`}>
          {t("Bookings.photosLink")}
        </Link>
      </p>
      <Notices detail={detail} />
      <dl className={styles.details}>
        <div className={styles.detail}>
          <dt>{t("Bookings.detail.termsLabel")}</dt>
          <dd>{termsLine(t, detail)}</dd>
        </div>
        {rows.map(([name, value]) => (
          <div key={name} className={styles.detail}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
        <div className={styles.detail}>
          <dt>{t("Bookings.detail.photoRelease")}</dt>
          <dd>
            {signedRelease === undefined
              ? t("Bookings.detail.textsNone", { summary })
              : t("Bookings.detail.textsSigned", {
                  release: signedRelease.releaseTextVersion,
                  rules: signedRelease.rulesTextVersion,
                  summary,
                })}
          </dd>
        </div>
      </dl>
      <ActionArea
        detail={detail}
        now={now}
        paymentsConfigured={paymentsConfigured}
      />
      <PaymentsTable detail={detail} />
      <ul className={styles.signers}>
        {signers.map((signer) => (
          <Signer
            key={signer.release?.id ?? `${signer.role}-${signer.adultIndex}`}
            t={t}
            signer={signer}
            childNames={booking.childrenFirstNames}
            copyLinks={copyLinks}
            bookingId={booking.id}
          />
        ))}
      </ul>
      <section className={styles.changes}>
        <h2 className={styles.sectionTitle}>{t("Bookings.changes.title")}</h2>
        {changes.length === 0 ? (
          <p className={styles.muted}>{t("Bookings.changes.none")}</p>
        ) : (
          <ul className={styles.changeList}>
            {changes.map((line) => (
              <li key={line.key}>
                <span>{line.text}</span>{" "}
                <span className={styles.muted}>{line.recorded}</span>
              </li>
            ))}
          </ul>
        )}
        <ReleaseChangeForm
          bookingId={booking.id}
          signers={signers.flatMap((signer) =>
            signer.release === undefined
              ? []
              : [{ releaseId: signer.release.id, name: signer.name }],
          )}
        />
      </section>
    </>
  );
}
