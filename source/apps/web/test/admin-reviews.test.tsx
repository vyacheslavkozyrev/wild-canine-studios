import { cleanup, render, screen, within } from "@testing-library/react";
import type { AdminReviewList, AdminReviewView } from "@wcs/server";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { adminSections } from "../admin/sections";
import { AdminMenu } from "../components/admin/frame/admin-menu";
import { AdminNav } from "../components/admin/frame/admin-nav";
import { ReviewsPage } from "../components/admin/reviews/reviews-page";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";

// The admin Reviews page and the waiting badge (F-22 screens 11 and 14;
// AC-022, AC-023, AC-025, AC-027, AC-028, AC-030).

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/reviews",
  useRouter: () => ({ refresh: () => undefined }),
}));

afterEach(cleanup);

function renderInAdmin(ui: ReactNode) {
  return render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      {ui}
    </NextIntlClientProvider>,
  );
}

function review(over: Partial<AdminReviewView>): AdminReviewView {
  return {
    id: "r",
    status: "submitted",
    shownName: "Sam O.",
    rating: 5,
    text: "Line one\nLine two <b>x</b>",
    language: "en",
    submittedAt: "2026-12-18T15:00:00.000Z",
    disclosures: [],
    ...over,
  };
}

const list: AdminReviewList = {
  waiting: [
    review({ id: "w1", disclosures: ["discountOrGift"] }),
    review({ id: "w2", shownName: "Pat R.", rating: 1 }),
  ],
  published: [
    review({
      id: "p1",
      status: "published",
      shownName: "Maria G.",
      language: "es",
    }),
  ],
  removed: [
    review({
      id: "x1",
      status: "removed",
      shownName: "Lee T.",
      removalReason: "spam",
      removedAt: "2026-12-01T15:00:00.000Z",
    }),
  ],
};

describe("F-22 AC-022 the admin list", () => {
  it("F-22 AC-022 shows three groups with counts, in order", () => {
    renderInAdmin(<ReviewsPage reviews={list} />);
    const headings = screen
      .getAllByRole("heading", { level: 2 })
      .map((h) => h.textContent);
    expect(headings).toEqual([
      "Waiting for a check (2)",
      "Published (1)",
      "Removed (1)",
    ]);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "Reviews",
    );
  });

  it("F-22 AC-022 shows stars as text, date, language, plain text and disclosure", () => {
    renderInAdmin(<ReviewsPage reviews={list} />);
    const group = within(
      screen.getByRole("region", { name: /Waiting for a check/ }),
    );
    expect(group.getAllByRole("img")[0]?.getAttribute("aria-label")).toBe(
      "5 out of 5 stars",
    );
    expect(
      group.getAllByText(/Dec 18, 2026 · written in English/),
    ).toHaveLength(2);
    expect(group.getByText("Received a discount or gift")).toBeDefined();
    expect(group.getAllByText(/Line one/)[0]?.textContent).toBe(
      "Line one\nLine two <b>x</b>",
    );
  });

  it("F-22 AC-022 shows the empty text of a group with no review", () => {
    renderInAdmin(
      <ReviewsPage reviews={{ waiting: [], published: [], removed: [] }} />,
    );
    expect(screen.getByText("No review is waiting for a check.")).toBeDefined();
  });

  it("F-22 AC-022 says so when the reviews can't be read", () => {
    renderInAdmin(<ReviewsPage reviews={null} />);
    expect(screen.getByRole("alert").textContent).toContain(
      "could not be read",
    );
  });
});

describe("F-22 AC-023 AC-025 AC-028 the row buttons", () => {
  it("F-22 AC-023 a waiting review has Publish and Remove", () => {
    renderInAdmin(<ReviewsPage reviews={list} />);
    const group = within(
      screen.getByRole("region", { name: /Waiting for a check/ }),
    );
    expect(
      group.getAllByRole("button", { name: /Publish the review/ }),
    ).toHaveLength(2);
    expect(
      group.getAllByRole("button", { name: /Remove the review/ }),
    ).toHaveLength(2);
  });

  it("F-22 AC-025 a published review has Remove only", () => {
    renderInAdmin(<ReviewsPage reviews={list} />);
    const group = within(screen.getByRole("region", { name: /Published/ }));
    expect(group.queryByRole("button", { name: /Publish/ })).toBeNull();
    expect(
      group.getByRole("button", { name: /Remove the review by Maria G./ }),
    ).toBeDefined();
  });

  it("F-22 AC-028 a removed review shows its reason and date and no button", () => {
    renderInAdmin(<ReviewsPage reviews={list} />);
    const group = within(screen.getByRole("region", { name: /Removed/ }));
    expect(group.getByText("Removed: Spam")).toBeDefined();
    expect(group.getByText(/Removed Dec 1, 2026\./)).toBeDefined();
    expect(group.queryByRole("button")).toBeNull();
  });
});

describe("F-22 AC-027 the waiting badge", () => {
  it("F-22 AC-027 the Reviews entry shows the count with a text alternative", () => {
    renderInAdmin(<AdminNav waiting={2} />);
    const link = screen.getByRole("link", { name: /^Reviews/ });
    expect(link.textContent).toContain("2 waiting for a check");
    expect(link.getAttribute("aria-current")).toBe("page");
    expect(screen.getAllByRole("link")).toHaveLength(adminSections.length);
  });

  it.each([0, null])("F-22 AC-027 no badge for %s", (waiting) => {
    renderInAdmin(<AdminNav waiting={waiting} />);
    expect(screen.getByRole("link", { name: "Reviews" })).toBeDefined();
  });

  it("F-22 AC-027 the phone Menu button carries the count", () => {
    renderInAdmin(
      <AdminMenu bar={null} account={null} waiting={2}>
        <p />
      </AdminMenu>,
    );
    expect(screen.getByRole("button", { name: "Menu · 2" })).toBeDefined();
  });
});
