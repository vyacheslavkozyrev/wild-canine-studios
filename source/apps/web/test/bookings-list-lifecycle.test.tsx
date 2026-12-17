import { cleanup, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it } from "vitest";
import type { BookingRequestRow } from "@wcs/server";
import { BookingsList } from "../components/admin/bookings/bookings-list";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";

// The gallery columns of the admin bookings list (F-21 screen 10).

const texts = adminMessages.Admin.Photos.lifecycle.status;

const row = (
  id: string,
  clientName: string,
  extra: Partial<BookingRequestRow> = {},
): BookingRequestRow => ({
  id,
  createdAt: "2026-12-01T18:00:00.000Z",
  clientName,
  serviceName: "Standard",
  status: "delivered",
  signedCount: 1,
  requiredCount: 1,
  releaseSummary: "1 of 1 signed",
  overdue: false,
  ...extra,
});

function show(rows: BookingRequestRow[]) {
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      <h1 id="h">Bookings</h1>
      <BookingsList rows={rows} total={rows.length} labelledBy="h" />
    </NextIntlClientProvider>,
  );
}

const rowOf = (name: string) =>
  screen.getByRole("link", { name: new RegExp(name) }).closest("tr")!; // eslint-disable-line @typescript-eslint/no-non-null-assertion -- the row exists in these tests

afterEach(cleanup);

describe("F-21 the bookings list gallery columns", () => {
  it("F-21 AC-047 shows the status, close date and deletion date of a gallery", () => {
    show([
      row("a", "Sam Ortiz", {
        gallery: {
          status: "open",
          closesAt: "2027-02-12T18:00:00.000Z",
          deleteAfter: "2027-12-14T18:00:00.000Z",
        },
      }),
      row("b", "Ana Ruiz", {
        gallery: {
          status: "photos_deleted",
          closesAt: "2026-02-20T18:00:00.000Z",
          deleteAfter: "2026-12-19T18:00:00.000Z",
          photosDeletedAt: "2026-12-19T19:00:00.000Z",
        },
      }),
    ]);
    const sam = within(rowOf("Sam Ortiz"));
    expect(sam.getByText(texts.open, { selector: "span" })).toBeDefined();
    expect(sam.getByText("Feb 12, 2027")).toBeDefined();
    expect(sam.getByText("Dec 14, 2027")).toBeDefined();
    const ana = within(rowOf("Ana Ruiz"));
    expect(ana.getByText(texts.photos_deleted)).toBeDefined();
    expect(ana.getByText("Feb 20, 2026")).toBeDefined();
    expect(ana.getByText("Dec 19, 2026")).toBeDefined();
  });

  it("F-21 AC-047 shows the closed and restored statuses", () => {
    show([
      row("a", "Mia Chen", {
        gallery: {
          status: "closed",
          closesAt: "2027-01-08T18:00:00.000Z",
          deleteAfter: "2027-11-07T18:00:00.000Z",
        },
      }),
      row("b", "Leo Park", {
        gallery: {
          status: "restored",
          closesAt: "2027-03-06T18:00:00.000Z",
          deleteAfter: "2027-10-09T18:00:00.000Z",
          reopenedUntil: "2027-03-06T18:00:00.000Z",
        },
      }),
    ]);
    expect(within(rowOf("Mia Chen")).getByText(texts.closed)).toBeDefined();
    expect(within(rowOf("Leo Park")).getByText(texts.restored)).toBeDefined();
  });

  it("F-21 AC-047 shows no status or date for a booking without a gallery", () => {
    show([row("c", "Jo Webb", { status: "confirmed" })]);
    const jo = within(rowOf("Jo Webb"));
    for (const text of Object.values(texts)) {
      // The "Open" link of the row has the same word as the open status.
      expect(
        jo.queryAllByText(text).filter((el) => el.closest("a") === null),
      ).toHaveLength(0);
    }
    expect(
      jo.getAllByRole("img", { name: "No gallery published" }),
    ).toHaveLength(3);
    expect(jo.getByText(/^Closes:/).parentElement?.textContent).toBe(
      "Closes: —",
    );
    expect(jo.getByText(/^Deletion date:/).parentElement?.textContent).toBe(
      "Deletion date: —",
    );
    expect(jo.queryByText(/\d{4}$/)).toBeNull();
  });

  it("F-21 AC-049 names the gallery columns from admin.en.json", () => {
    show([row("a", "Sam Ortiz")]);
    for (const name of ["Gallery", "Closes", "Deletion date"]) {
      expect(screen.getByRole("columnheader", { name })).toBeDefined();
    }
    expect(adminMessages.Admin.Bookings.columns.gallery).toBe("Gallery");
  });
});
