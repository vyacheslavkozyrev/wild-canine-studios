import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it } from "vitest";
import type { GalleryLifecycleView } from "@wcs/server";
import { LifecyclePanel } from "../components/admin/bookings/lifecycle-panel";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";

// The admin lifecycle panel (F-21 screens 06 to 09).

const texts = adminMessages.Admin.Photos.lifecycle;

// Noon in Chicago, so the day does not depend on the zone's offset.
const base: GalleryLifecycleView = {
  status: "open",
  publishedAt: "2026-12-14T18:00:00.000Z",
  closesAt: "2027-02-12T18:00:00.000Z",
  deleteAfter: "2027-12-14T18:00:00.000Z",
  restoringPayments: [],
  reminders: [],
};

function show(view: GalleryLifecycleView) {
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      <LifecyclePanel lifecycle={view} />
    </NextIntlClientProvider>,
  );
}

afterEach(cleanup);

describe("F-21 the admin lifecycle panel", () => {
  it("F-21 AC-045 shows the dates as end of day in Chicago and the open status", () => {
    show(base);
    expect(screen.getByText("Dec 14, 2026")).toBeDefined();
    expect(
      screen.getByText("Feb 12, 2027, end of day (Chicago)"),
    ).toBeDefined();
    expect(
      screen.getByText("Dec 14, 2027, end of day (Chicago)"),
    ).toBeDefined();
    expect(screen.getByText(texts.status.open)).toBeDefined();
    expect(screen.getByText(texts.none)).toBeDefined();
    expect(screen.getByText(texts.payments.none)).toBeDefined();
  });

  it.each([
    ["closed", texts.status.closed],
    ["restored", texts.status.restored],
  ] as const)("F-21 AC-045 shows the status %s", (status, label) => {
    show({
      ...base,
      status,
      ...(status === "restored" && {
        reopenedUntil: "2027-03-06T18:00:00.000Z",
      }),
    });
    expect(screen.getByText(label)).toBeDefined();
    if (status === "restored") {
      expect(
        screen.getByText("Mar 6, 2027, end of day (Chicago)"),
      ).toBeDefined();
    }
  });

  it("F-21 AC-046 lists the restoring payments, flags one that needs a refund and shows the reminders without an address", () => {
    show({
      ...base,
      status: "restored",
      reopenedUntil: "2027-03-06T18:00:00.000Z",
      restoringPayments: [
        {
          id: "p1",
          amountCents: 2000,
          status: "succeeded",
          at: "2027-02-24T18:00:00.000Z",
        },
        {
          id: "p2",
          amountCents: 2000,
          status: "succeeded",
          at: "2027-02-20T18:00:00.000Z",
          needsRefund: "gallery_open",
        },
      ],
      reminders: [
        {
          kind: "closing",
          forDate: "2027-02-12T18:00:00.000Z",
          state: "sent",
          at: "2027-02-05T18:00:00.000Z",
        },
        {
          kind: "closing",
          forDate: "2027-03-06T18:00:00.000Z",
          state: "failed",
          reason: "not_configured",
          at: "2027-02-27T18:00:00.000Z",
        },
      ],
    });
    expect(screen.getAllByText(/\$20\.00/)).toHaveLength(2);
    expect(screen.getAllByText(texts.payments.needsRefund)).toHaveLength(1);
    expect(screen.getByText(texts.payments.gallery_open)).toBeDefined();
    expect(
      screen.getByText(/Feb 5, 2027 · Closing reminder \(for Feb 12, 2027\)/),
    ).toBeDefined();
    expect(screen.getByText(/Failed: not_configured/)).toBeDefined();
    expect(document.body.textContent).not.toContain("@");
  });

  it("F-21 AC-048 says the photos were deleted on the date and offers no photo, link or action", () => {
    show({
      ...base,
      status: "photos_deleted",
      photosDeletedAt: "2027-12-14T18:00:00.000Z",
    });
    expect(
      screen.getByText(
        "The originals, previews and zip were deleted on Dec 14, 2027.",
      ),
    ).toBeDefined();
    expect(screen.getByText("Dec 14, 2027 (done)")).toBeDefined();
    expect(screen.getByText(texts.status.photos_deleted)).toBeDefined();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(screen.queryAllByRole("link")).toHaveLength(0);
    expect(screen.queryAllByRole("img")).toHaveLength(0);
  });
});
