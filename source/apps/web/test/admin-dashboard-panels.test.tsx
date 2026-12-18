import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { DashboardView } from "@wcs/server";
import { PaymentsPanel } from "../components/admin/dashboard/payments-panel";
import {
  ClosingPanel,
  DeletingPanel,
  MissingSignaturesPanel,
  ReferralsPanel,
  RequestsPanel,
  ReviewsPanel,
  StatesPanel,
  ToDeliverPanel,
  UpcomingPanel,
  WaitingPanel,
} from "../components/admin/dashboard/panels";

// The panels of the dashboard (F-23 screens 01 to 03) from fixed read results.

afterEach(cleanup);

const ok = <T,>(value: T) => ({ ok: true as const, value });
const list = <T,>(rows: T[], more = 0) =>
  ok({ rows, more, total: rows.length + more });
const region = (name: string) => screen.getByRole("region", { name });
const zero = {
  deposit: 0,
  balance: 0,
  restoring: 0,
  receivedCents: 0,
  refundedCents: 0,
  netCents: 0,
};

describe("F-23 bookings by state", () => {
  const counts = {
    requested: 3,
    awaiting_deposit: 1,
    confirmed: 4,
    in_editing: 2,
    gallery_open: 3,
    delivered: 12,
    closed: 2,
    expired: 0,
    declined: 2,
    cancelled_by_client: 1,
    cancelled_by_studio: 0,
  };

  it("F-23 AC-001 AC-003 shows every state with its count, linked to the Requests filter", () => {
    render(<StatesPanel result={ok(counts)} />);
    const panel = region("Bookings by state");
    expect(within(panel).getByText("30 bookings")).toBeDefined();
    expect(within(panel).getAllByRole("link")).toHaveLength(11);
    expect(
      within(panel)
        .getByRole("link", { name: /^Requested/ })
        .getAttribute("href"),
    ).toBe("/admin/bookings?filter=requested");
    expect(
      within(panel)
        .getByRole("link", { name: /^Delivered/ })
        .getAttribute("href"),
    ).toBe("/admin/bookings?filter=in_progress");
    expect(
      within(panel)
        .getByRole("link", { name: /^Cancelled by studio/ })
        .getAttribute("href"),
    ).toBe("/admin/bookings?filter=cancelled");
  });

  it("F-23 AC-002 shows zeros, not an error, with no bookings", () => {
    const zeros = Object.fromEntries(
      Object.keys(counts).map((key) => [key, 0]),
    ) as typeof counts;
    render(<StatesPanel result={ok(zeros)} />);
    expect(screen.getByText("0 bookings")).toBeDefined();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("F-23 requests and sessions", () => {
  it("F-23 AC-004 lists the requests with service and date, the name linking to the booking, and 'and N more'", () => {
    render(
      <RequestsPanel
        result={list(
          [
            {
              bookingId: "b1",
              clientName: "Maria G.",
              serviceName: "Standard",
              requestedAt: "2026-12-14T18:00:00.000Z",
            },
          ],
          5,
        )}
      />,
    );
    const panel = region("Requests to answer");
    expect(
      within(panel)
        .getByRole("link", { name: "Maria G." })
        .getAttribute("href"),
    ).toBe("/admin/bookings/b1");
    expect(
      within(panel).getByText("Standard · requested Dec 14"),
    ).toBeDefined();
    expect(within(panel).getByText("and 5 more")).toBeDefined();
    expect(
      within(panel)
        .getByRole("link", { name: "Open Requests →" })
        .getAttribute("href"),
    ).toBe("/admin/bookings");
  });

  it("F-23 AC-009 shows the empty message for requests, upcoming sessions and signatures", () => {
    render(
      <>
        <RequestsPanel result={list([])} />
        <UpcomingPanel result={list([])} />
        <MissingSignaturesPanel result={list([])} />
      </>,
    );
    expect(screen.getByText("No requests are waiting.")).toBeDefined();
    expect(screen.getByText("No sessions in the next 14 days.")).toBeDefined();
    expect(screen.getByText("No signatures are missing.")).toBeDefined();
  });

  it("F-23 AC-005 AC-006 shows the session in Chicago time with pets, service and a signature warning only when one is missing", () => {
    render(
      <UpcomingPanel
        result={list([
          {
            bookingId: "b1",
            clientName: "Sam O.",
            serviceName: "Standard",
            petNames: ["Biscuit"],
            signaturesMissing: 1,
            agreedTime: "2026-12-19T16:00:00.000Z",
          },
          {
            bookingId: "b2",
            clientName: "Jo K.",
            serviceName: "Gotcha Day",
            petNames: ["Rex", "Mia"],
            signaturesMissing: 0,
            agreedTime: "2026-12-20T20:00:00.000Z",
          },
        ])}
      />,
    );
    const panel = region("Upcoming sessions");
    expect(
      within(panel).getByText("Sat Dec 19, 10:00 am · Biscuit · Standard"),
    ).toBeDefined();
    expect(
      within(panel).getByText("Sun Dec 20, 2:00 pm · Rex, Mia · Gotcha Day"),
    ).toBeDefined();
    expect(within(panel).getAllByText(/signature/)).toHaveLength(1);
    expect(within(panel).getByText("1 signature missing")).toBeDefined();
  });

  it("F-23 AC-007 lists the missing signatures with the count and no signer detail", () => {
    render(
      <MissingSignaturesPanel
        result={list([
          {
            bookingId: "b1",
            clientName: "Kim L.",
            serviceName: "Standard",
            agreedTime: new Date("2027-01-09T18:00:00.000Z"),
            missing: 2,
          },
        ])}
      />,
    );
    const panel = region("Missing signatures");
    expect(within(panel).getByText("2 missing")).toBeDefined();
    expect(within(panel).getByText("Standard · session Jan 9")).toBeDefined();
    expect(
      within(panel).getByRole("link", { name: "Kim L." }).getAttribute("href"),
    ).toBe("/admin/bookings/b1");
  });
});

describe("F-23 deliveries and the client's side", () => {
  it("F-23 AC-010 AC-015 marks overdue and due soon as text and links to the Photos page", () => {
    render(
      <ToDeliverPanel
        result={list(
          [
            {
              bookingId: "b1",
              clientName: "Lee T.",
              serviceName: "Holiday mini",
              dueDate: "2026-12-17",
              overdue: true,
              dueSoon: false,
            },
            {
              bookingId: "b2",
              clientName: "Ana P.",
              serviceName: "Standard",
              dueDate: "2026-12-21",
              overdue: false,
              dueSoon: true,
            },
            {
              bookingId: "b3",
              clientName: "Sam O.",
              serviceName: "Standard",
              dueDate: "2026-12-27",
              overdue: false,
              dueSoon: false,
            },
          ],
          5,
        )}
      />,
    );
    const panel = region("Photos to deliver");
    expect(within(panel).getByText("Overdue")).toBeDefined();
    expect(within(panel).getByText("Due soon")).toBeDefined();
    expect(within(panel).getByText("Holiday mini · due Dec 17")).toBeDefined();
    expect(within(panel).getAllByRole("listitem")).toHaveLength(3);
    expect(within(panel).getByText("and 5 more")).toBeDefined();
    expect(
      within(panel).getByRole("link", { name: "Lee T." }).getAttribute("href"),
    ).toBe("/admin/bookings/b1/photos");
  });

  it("F-23 AC-013 AC-015 shows the days since publishing and the stage, linked to the Photos page", () => {
    render(
      <WaitingPanel
        result={list([
          {
            bookingId: "b1",
            clientName: "Jo K.",
            serviceName: "Standard",
            stage: "selecting" as const,
            daysSincePublished: 9,
          },
          {
            bookingId: "b2",
            clientName: "Mia R.",
            serviceName: "Standard",
            stage: "awaiting_payment" as const,
            daysSincePublished: 1,
          },
        ])}
      />,
    );
    const panel = region("Waiting for the client");
    expect(within(panel).getByText("Published 9 days ago")).toBeDefined();
    expect(within(panel).getByText("Published 1 day ago")).toBeDefined();
    expect(within(panel).getByText("Selecting")).toBeDefined();
    expect(within(panel).getByText("Awaiting payment")).toBeDefined();
    expect(
      within(panel).getByRole("link", { name: "Mia R." }).getAttribute("href"),
    ).toBe("/admin/bookings/b2/photos");
  });
});

describe("F-23 money", () => {
  const month = {
    deposit: 8000,
    balance: 61000,
    restoring: 2000,
    receivedCents: 71000,
    refundedCents: 2000,
    netCents: 69000,
  };

  it("F-23 AC-016 shows both periods per kind, the refunds and the net as dollars", () => {
    render(
      <PaymentsPanel
        result={ok({
          month,
          last30Days: { ...month, deposit: 14000, netCents: 96000 },
          needsRefund: [],
        })}
      />,
    );
    const panel = region("Payments");
    const row = (name: string) =>
      within(panel).getByRole("row", { name: new RegExp(`^${name}`) });
    expect(row("Deposits").textContent).toContain("$80.00");
    expect(row("Deposits").textContent).toContain("$140.00");
    expect(row("Balances").textContent).toContain("$610.00");
    expect(row("Restoring fees").textContent).toContain("$20.00");
    expect(row("Refunded").textContent).toContain("−$20.00");
    expect(row("Net").textContent).toContain("$690.00");
    expect(row("Net").textContent).toContain("$960.00");
    expect(within(panel).queryByRole("status")).toBeNull();
  });

  it("F-23 AC-021 shows $0.00 everywhere with no payments", () => {
    render(
      <PaymentsPanel
        result={ok({ month: zero, last30Days: zero, needsRefund: [] })}
      />,
    );
    const panel = region("Payments");
    expect(within(panel).getAllByText("$0.00")).toHaveLength(10);
  });

  it("F-23 AC-020 shows the refund notice with a link to the booking", () => {
    render(
      <PaymentsPanel
        result={ok({
          month,
          last30Days: month,
          needsRefund: [
            { paymentId: "p1", bookingId: "b9", amountCents: 2000 },
            { paymentId: "p2", bookingId: "b8", amountCents: 2000 },
          ],
        })}
      />,
    );
    const notice = within(region("Payments")).getByRole("status");
    expect(within(notice).getByText("2 payments need a refund")).toBeDefined();
    const links = within(notice).getAllByRole("link");
    expect(links.map((a) => a.getAttribute("href"))).toEqual([
      "/admin/bookings/b9",
      "/admin/bookings/b8",
    ]);
  });

  it("F-23 AC-022 shows the total owed and each referrer linked to its page, with 'and N more'", () => {
    render(
      <ReferralsPanel
        result={ok({
          totalOwedCents: 8400,
          rows: [
            { referrerId: "r1", name: "Ana P.", owedCents: 5400 },
            { referrerId: "r2", name: "Rex Walks", owedCents: 3000 },
          ],
          shown: [
            { referrerId: "r1", name: "Ana P.", owedCents: 5400 },
            { referrerId: "r2", name: "Rex Walks", owedCents: 3000 },
          ],
          more: 2,
        })}
      />,
    );
    const panel = region("Referral shares owed");
    expect(within(panel).getByText("$84.00")).toBeDefined();
    expect(within(panel).getByText("$54.00")).toBeDefined();
    expect(
      within(panel)
        .getByRole("link", { name: "Rex Walks" })
        .getAttribute("href"),
    ).toBe("/admin/referrals/r2");
    expect(within(panel).getByText("and 2 more")).toBeDefined();
  });

  it("F-23 AC-023 shows the empty message when nothing is owed", () => {
    render(
      <ReferralsPanel
        result={ok({ totalOwedCents: 0, rows: [], shown: [], more: 0 })}
      />,
    );
    expect(screen.getByText("No referral share is owed.")).toBeDefined();
    expect(
      within(region("Referral shares owed")).getByText("$0.00"),
    ).toBeDefined();
  });
});

describe("F-23 reviews and deadlines", () => {
  it("F-23 AC-024 shows the waiting number with a link to Reviews, and the empty message at 0", () => {
    const { rerender } = render(<ReviewsPanel result={ok(2)} />);
    expect(screen.getByText("2 waiting")).toBeDefined();
    expect(
      screen.getByRole("link", { name: "Open Reviews →" }).getAttribute("href"),
    ).toBe("/admin/reviews");
    rerender(<ReviewsPanel result={ok(0)} />);
    expect(screen.getByText("No reviews waiting.")).toBeDefined();
    expect(screen.getByRole("link", { name: "Open Reviews →" })).toBeDefined();
  });

  it("F-23 AC-026 AC-029 shows the close date, delivered or not and the reminder, linked to the Photos page", () => {
    render(
      <ClosingPanel
        result={list([
          {
            bookingId: "b1",
            clientName: "Sam O.",
            serviceName: "Standard",
            closesAt: new Date("2027-01-03T18:00:00.000Z"),
            delivered: true,
            reminder: "sent" as const,
          },
          {
            bookingId: "b2",
            clientName: "Jo K.",
            serviceName: "Standard",
            closesAt: new Date("2027-01-12T18:00:00.000Z"),
            delivered: false,
            reminder: "not_yet_due" as const,
          },
          {
            bookingId: "b3",
            clientName: "Al B.",
            serviceName: "Standard",
            closesAt: new Date("2027-01-13T18:00:00.000Z"),
            delivered: false,
            reminder: "failed" as const,
          },
        ])}
      />,
    );
    const panel = region("Galleries closing");
    expect(within(panel).getByText("Closes Jan 3")).toBeDefined();
    expect(within(panel).getByText("Delivered · reminder sent")).toBeDefined();
    expect(
      within(panel).getByText("Not delivered · reminder not yet due"),
    ).toBeDefined();
    expect(
      within(panel).getByText("Not delivered · reminder failed"),
    ).toBeDefined();
    expect(
      within(panel).getByRole("link", { name: "Jo K." }).getAttribute("href"),
    ).toBe("/admin/bookings/b2/photos");
  });

  it("F-23 AC-027 AC-029 shows the deletion date and the reminder", () => {
    render(
      <DeletingPanel
        result={list([
          {
            bookingId: "b1",
            clientName: "Kim L.",
            serviceName: "Standard",
            deleteAfter: new Date("2027-01-10T18:00:00.000Z"),
            reminder: "not_yet_due" as const,
          },
        ])}
      />,
    );
    const panel = region("Photos being deleted");
    expect(within(panel).getByText("Deletes Jan 10")).toBeDefined();
    expect(within(panel).getByText("Reminder not yet due")).toBeDefined();
  });

  it("F-23 AC-030 shows the empty message for both lists", () => {
    render(
      <>
        <ClosingPanel result={list([])} />
        <DeletingPanel result={list([])} />
      </>,
    );
    expect(
      screen.getByText("No galleries close in the next 30 days."),
    ).toBeDefined();
    expect(
      screen.getByText("No photos will be deleted in the next 30 days."),
    ).toBeDefined();
  });
});

describe("F-23 AC-035 what a row shows", () => {
  it("F-23 AC-035 renders no email, phone, address or token from a row", () => {
    const row = {
      bookingId: "b1",
      clientName: "Maria G.",
      serviceName: "Standard",
      requestedAt: "2026-12-14T18:00:00.000Z",
    };
    const { container } = render(
      <RequestsPanel result={list([row]) as DashboardView["requests"]} />,
    );
    expect(container.textContent).not.toMatch(/@|token|http/i);
  });
});
