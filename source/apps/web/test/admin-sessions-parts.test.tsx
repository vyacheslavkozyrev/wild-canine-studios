import { cleanup, render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { MonthBar } from "../components/admin/sessions/month-bar";
import {
  DayHeading,
  EmptyNotice,
  ErrorNotice,
  SessionRow,
} from "../components/admin/sessions/session-row";
import { adminMessages } from "../i18n/admin";

// The building blocks of the Sessions page (F-34 screens 01 to 04).

afterEach(cleanup);

const row = {
  bookingId: "b-1",
  clientName: "Maya Ortiz",
  petNames: ["Luna", "Max"],
  serviceName: "Family session",
  agreedTime: "2026-12-19T16:00:00.000Z",
  status: "confirmed" as const,
};

describe("F-34 month bar", () => {
  it("F-34 AC-015 names the month and year as the heading", () => {
    render(
      <MonthBar
        month="2027-03"
        previous="2027-02"
        next="2027-04"
        current="2026-12"
      />,
    );
    expect(screen.getByRole("heading", { name: "March 2027" })).toBeDefined();
  });

  it("F-34 AC-014 links to the neighbouring months and shows Today only away from the current month", () => {
    render(
      <MonthBar
        month="2027-03"
        previous="2027-02"
        next="2027-04"
        current="2026-12"
      />,
    );
    expect(
      screen.getByRole("link", { name: /Previous month/ }).getAttribute("href"),
    ).toBe("/admin/sessions?month=2027-02");
    expect(
      screen.getByRole("link", { name: /Next month/ }).getAttribute("href"),
    ).toBe("/admin/sessions?month=2027-04");
    expect(
      screen.getByRole("link", { name: /Today/ }).getAttribute("href"),
    ).toBe("/admin/sessions");
    cleanup();
    render(
      <MonthBar
        month="2026-12"
        previous="2026-11"
        next="2027-01"
        current="2026-12"
      />,
    );
    expect(screen.queryByRole("link", { name: /Today/ })).toBeNull();
    expect(
      screen.getByRole("link", { name: /Next month, January 2027/ }),
    ).toBeDefined();
  });
});

describe("F-34 session row", () => {
  it("F-34 AC-008 shows the weekday and the date in the day heading", () => {
    render(<DayHeading date="2026-12-19" />);
    expect(
      screen.getByRole("heading", { name: "Saturday, December 19" }),
    ).toBeDefined();
  });

  it("F-34 AC-009 shows the Chicago time, client, pets, service and the state as text", () => {
    render(
      <ul>
        <SessionRow row={row} />
      </ul>,
    );
    const item = screen.getByRole("listitem");
    expect(within(item).getByText("10:00 am")).toBeDefined();
    expect(within(item).getByText("Maya Ortiz")).toBeDefined();
    expect(within(item).getByText("Luna, Max · Family session")).toBeDefined();
    expect(within(item).getByText("Confirmed")).toBeDefined();
  });

  it("F-34 AC-009 writes the deposit wait as Deposit not paid", () => {
    render(
      <ul>
        <SessionRow row={{ ...row, status: "awaiting_deposit" }} />
      </ul>,
    );
    expect(screen.getByText("Deposit not paid")).toBeDefined();
  });

  it("F-34 AC-011 shows a past confirmed session like any other", () => {
    render(
      <ul>
        <SessionRow row={{ ...row, agreedTime: "2026-12-12T16:00:00.000Z" }} />
      </ul>,
    );
    expect(screen.getByText("Confirmed")).toBeDefined();
    expect(screen.getByText("10:00 am")).toBeDefined();
  });

  it("F-34 AC-016 links to the request and to the Photos page with the client in the name", () => {
    render(
      <ul>
        <SessionRow row={row} />
      </ul>,
    );
    expect(
      screen
        .getByRole("link", { name: "Photos, Maya Ortiz" })
        .getAttribute("href"),
    ).toBe("/admin/bookings/b-1/photos");
    expect(
      screen
        .getByRole("link", { name: "Request, Maya Ortiz" })
        .getAttribute("href"),
    ).toBe("/admin/bookings/b-1");
    expect(screen.getByText("Photos")).toBeDefined();
  });

  it("F-34 AC-009 shows no email, address or token", () => {
    const { container } = render(
      <ul>
        <SessionRow row={row} />
      </ul>,
    );
    expect(container.textContent).not.toMatch(/@|token|address/i);
  });
});

describe("F-34 notices", () => {
  it("F-34 AC-010 names the month in the empty notice", () => {
    render(<EmptyNotice month="March 2027" />);
    expect(screen.getByText("No sessions in March 2027.")).toBeDefined();
  });

  it("F-34 AC-022 shows the code only and a retry link to the page's own address", () => {
    render(
      <ErrorNotice
        code="read_failed"
        retryHref="/admin/sessions?month=2027-03"
      />,
    );
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("code: read_failed");
    expect(
      within(alert)
        .getByRole("link", { name: "Try again" })
        .getAttribute("href"),
    ).toBe("/admin/sessions?month=2027-03");
  });
});

describe("F-34 AC-023 texts and tokens", () => {
  it("F-34 AC-023 has its texts in admin.en.json", () => {
    expect(adminMessages.Admin.Sessions.title).toBe("Sessions");
    expect(adminMessages.Admin.Sessions.subtitle).toContain("Chicago time");
  });

  it("F-34 AC-023 uses tokens only for colours", () => {
    const css = readFileSync(
      join(process.cwd(), "components/admin/sessions/sessions.module.css"),
      "utf8",
    );
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
  });
});
