import {
  groupByStudioDay,
  neighbourMonths,
  sessionMonth,
  sessionsOfMonth,
  type BookingStatus,
  type CalendarDate,
  type SessionMonth,
} from "@wcs/core";
import { guarded } from "../content/read-result.js";
import { bookingEntity } from "../payments/booking-entity.js";
import type { Repositories } from "../repositories/types.js";

// The read function of the admin Sessions page (F-34). It reads the bookings
// once, picks and groups the sessions of one Chicago month with `core` and
// writes nothing. A row carries the booking id, the client's name, the pets'
// names, the service name, the agreed time and the status; never an email, an
// address, a signature, a release choice or a token. The caller passes the
// clock. The log holds a code only.

export interface SessionsContext {
  readonly repositories: Repositories;
  /** From the admin session of the page; anything else is refused. */
  readonly isAdmin: boolean;
  /** The `month` query value as received; anything invalid is this month. */
  readonly month: unknown;
  readonly now: Date;
}

export interface SessionRow {
  readonly bookingId: string;
  readonly clientName: string;
  readonly petNames: readonly string[];
  readonly serviceName: string;
  /** ISO instant of the agreed time. */
  readonly agreedTime: string;
  readonly status: BookingStatus;
}

export interface SessionsView {
  readonly month: SessionMonth;
  readonly previous: SessionMonth;
  readonly next: SessionMonth;
  readonly days: readonly {
    readonly date: CalendarDate;
    readonly sessions: readonly SessionRow[];
  }[];
}

export type SessionsResult =
  | { readonly ok: true; readonly value: SessionsView }
  | { readonly ok: false; readonly error: string };

export async function readSessions(
  context: SessionsContext,
): Promise<SessionsResult> {
  if (!context.isAdmin) return { ok: false, error: "forbidden" };
  const month = sessionMonth(context.month, context.now);
  const bookings = await guarded("booking", () =>
    context.repositories.bookings.list(),
  );
  if (!bookings.ok) {
    console.error("sessions", bookings.error.code);
    return { ok: false, error: bookings.error.code };
  }
  try {
    const sessions = sessionsOfMonth(
      bookings.value.map(bookingEntity),
      month,
    ).map((booking) => ({
      bookingId: booking.id,
      clientName: booking.client.name,
      petNames: booking.pets.map((pet) => pet.name),
      serviceName: booking.terms.name.en,
      agreedTime: booking.agreedTime,
      status: booking.status,
    }));
    const days = groupByStudioDay(sessions).map((day) => ({
      date: day.date,
      sessions: day.sessions.map((row) => ({
        ...row,
        agreedTime: row.agreedTime.toISOString(),
      })),
    }));
    return { ok: true, value: { month, ...neighbourMonths(month), days } };
  } catch {
    console.error("sessions", "failed");
    return { ok: false, error: "failed" };
  }
}
