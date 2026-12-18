import {
  bookingStateCounts,
  galleriesClosing,
  limitRows,
  missingSignatures,
  paymentTotals,
  photosBeingDeleted,
  photosToDeliver,
  referralOwed,
  requestsToAnswer,
  upcomingSessions,
  waitingForClient,
  type BookingDocument,
  type BookingStatus,
  type GalleryDocument,
  type GalleryForDashboard,
  type MissingSignatureRow,
  type PaymentTotals,
  type PhotoToDeliverRow,
  type PhotosBeingDeletedRow,
  type GalleryClosingRow,
  type ReferralOwed,
  type WaitingForClientRow,
} from "@wcs/core";
import { guarded, type ReadResult } from "../content/read-result.js";
import { bookingEntity, releaseEntity } from "../payments/booking-entity.js";
import type { Repositories } from "../repositories/types.js";
import { reviewsWaitingCount } from "../reviews/admin.js";

// The read function of the admin dashboard (F-23). It reads each repository
// once, builds every panel with `core` and writes nothing. A panel whose read
// failed is `{ ok: false, error }` with a code only; the others still return.
// A row carries an id, the client's name and figures; never an email, an
// address, a signature, a release choice or a token. The caller (page or
// route) passes the clock; nothing here reads it. The log holds counts and
// codes only.

export interface DashboardContext {
  readonly repositories: Repositories;
  /** From the admin session of the page; anything else is refused. */
  readonly isAdmin: boolean;
  readonly now: Date;
}

export type PanelResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: string };

/** A row that links to a booking, with the name the Requests page shows. */
export type Named<T> = T & { readonly clientName: string };

export interface RowList<T> {
  /** At most `DASHBOARD_ROW_LIMIT` rows. */
  readonly rows: readonly T[];
  /** How many more rows there are than are shown. */
  readonly more: number;
  readonly total: number;
}

export interface RequestRow {
  readonly bookingId: string;
  readonly clientName: string;
  readonly requestedAt: string;
}

export interface UpcomingRow {
  readonly bookingId: string;
  readonly clientName: string;
  readonly agreedTime: string;
}

export interface DashboardView {
  readonly stateCounts: PanelResult<Record<BookingStatus, number>>;
  readonly requests: PanelResult<RowList<RequestRow>>;
  readonly upcoming: PanelResult<RowList<UpcomingRow>>;
  readonly missingSignatures: PanelResult<RowList<Named<MissingSignatureRow>>>;
  readonly toDeliver: PanelResult<RowList<Named<PhotoToDeliverRow>>>;
  readonly waiting: PanelResult<RowList<Named<WaitingForClientRow>>>;
  readonly payments: PanelResult<PaymentTotals>;
  readonly referrals: PanelResult<ReferralOwed>;
  readonly galleriesClosing: PanelResult<RowList<Named<GalleryClosingRow>>>;
  readonly photosBeingDeleted: PanelResult<
    RowList<Named<PhotosBeingDeletedRow>>
  >;
  readonly reviewsWaiting: PanelResult<number>;
}

export type DashboardResult =
  | { readonly ok: true; readonly value: DashboardView }
  | { readonly ok: false; readonly error: { readonly code: "forbidden" } };

const fromRead = <T>(read: ReadResult<T>): PanelResult<T> =>
  read.ok ? read : { ok: false, error: read.error.code };

function panel<T>(
  name: string,
  inputs: readonly ReadResult<unknown>[],
  build: () => T,
): PanelResult<T> {
  for (const input of inputs) {
    if (!input.ok) {
      console.error("dashboard", name, input.error.code);
      return { ok: false, error: input.error.code };
    }
  }
  try {
    return { ok: true, value: build() };
  } catch {
    console.error("dashboard", name, "failed");
    return { ok: false, error: "failed" };
  }
}

function list<T>(rows: readonly T[]): RowList<T> {
  const limited = limitRows(rows);
  return { rows: limited.rows, more: limited.more, total: rows.length };
}

function galleryForDashboard(
  document: GalleryDocument,
  status: BookingStatus,
): GalleryForDashboard {
  const time = (value: string | undefined) =>
    value === undefined ? undefined : new Date(value);
  return {
    gallery: {
      bookingId: document.bookingId,
      closesAt: new Date(document.closesAt),
      reopenedUntil: time(document.reopenedUntil),
      deleteAfter: new Date(document.deleteAfter),
      photosDeletedAt: time(document.photosDeletedAt),
      reminders: document.reminders?.map((reminder) => ({
        kind: reminder.kind,
        forDate: new Date(reminder.forDate),
        state: reminder.state,
      })),
    },
    status,
  };
}

export async function readDashboard(
  context: DashboardContext,
): Promise<DashboardResult> {
  if (!context.isAdmin) return { ok: false, error: { code: "forbidden" } };
  const { repositories: r, now } = context;
  const [
    bookings,
    releases,
    payments,
    orders,
    galleries,
    referrers,
    shares,
    payouts,
    reviews,
  ] = await Promise.all([
    guarded("booking", () => r.bookings.list()),
    guarded("release", () => r.releases.list()),
    guarded("payment", () => r.payments.list()),
    guarded("order", () => r.orders.list()),
    guarded("gallery", () => r.galleries.list()),
    guarded("referrer", () => r.referrers.list()),
    guarded("referralShare", () => r.referralShares.list()),
    guarded("payout", () => r.payouts.list()),
    reviewsWaitingCount(r),
  ]);

  const docs: readonly BookingDocument[] = bookings.ok ? bookings.value : [];
  const entities = docs.map((document) => ({
    ...bookingEntity(document),
    createdAt: new Date(document.createdAt),
  }));
  const names = new Map(docs.map((d) => [d.id, d.client.name]));
  const named = <T extends { readonly bookingId: string }>(
    row: T,
  ): Named<T> => ({ ...row, clientName: names.get(row.bookingId) ?? "" });
  const statusOf = new Map(docs.map((d) => [d.id, d.status]));

  const value: DashboardView = {
    stateCounts: panel("state_counts", [bookings], () =>
      bookingStateCounts(entities),
    ),
    requests: panel("requests", [bookings], () =>
      list(
        requestsToAnswer(entities).map((b) => ({
          bookingId: b.id,
          clientName: b.client.name,
          requestedAt: b.createdAt.toISOString(),
        })),
      ),
    ),
    upcoming: panel("upcoming", [bookings], () =>
      list(
        upcomingSessions(entities, now).flatMap((b) =>
          b.agreedTime === undefined
            ? []
            : [
                {
                  bookingId: b.id,
                  clientName: b.client.name,
                  agreedTime: b.agreedTime.toISOString(),
                },
              ],
        ),
      ),
    ),
    missingSignatures: panel("missing_signatures", [bookings, releases], () =>
      list(
        missingSignatures(
          entities,
          releases.ok ? releases.value.map(releaseEntity) : [],
        ).map(named),
      ),
    ),
    toDeliver: panel("to_deliver", [bookings], () =>
      list(photosToDeliver(entities, now).map(named)),
    ),
    waiting: panel("waiting", [bookings, galleries, orders], () =>
      list(
        waitingForClient(
          entities,
          galleries.ok
            ? galleries.value.map((g) => ({
                id: g.id,
                bookingId: g.bookingId,
                publishedAt: new Date(g.publishedAt),
              }))
            : [],
          orders.ok
            ? orders.value.flatMap((o) =>
                o.status === "selecting"
                  ? []
                  : [{ galleryId: o.galleryId, status: o.status }],
              )
            : [],
          now,
        ).map(named),
      ),
    ),
    payments: panel("payments", [payments], () =>
      paymentTotals(
        payments.ok
          ? payments.value.map((p) => ({ ...p, at: new Date(p.at) }))
          : [],
        now,
      ),
    ),
    referrals: panel("referrals", [referrers, shares, payouts], () =>
      referralOwed(
        shares.ok ? shares.value : [],
        payouts.ok ? payouts.value : [],
        referrers.ok ? referrers.value : [],
      ),
    ),
    galleriesClosing: panel("galleries_closing", [bookings, galleries], () => {
      const rows = galleries.ok
        ? galleries.value.flatMap((g) => {
            const status = statusOf.get(g.bookingId);
            return status === undefined ? [] : [galleryForDashboard(g, status)];
          })
        : [];
      return list(galleriesClosing(rows, now).map(named));
    }),
    photosBeingDeleted: panel(
      "photos_being_deleted",
      [bookings, galleries],
      () => {
        const rows = galleries.ok
          ? galleries.value.flatMap((g) => {
              const status = statusOf.get(g.bookingId);
              return status === undefined
                ? []
                : [galleryForDashboard(g, status)];
            })
          : [];
        return list(photosBeingDeleted(rows, now).map(named));
      },
    ),
    reviewsWaiting: fromRead(reviews),
  };
  return { ok: true, value };
}
