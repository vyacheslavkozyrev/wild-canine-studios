import { cleanup, render, screen } from "@testing-library/react";
import { getServerSession } from "next-auth/next";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { adminSections } from "../admin/sections";
import ReferralsPage, * as referralsPage from "../app/admin/(frame)/referrals/page";
import { ADMIN_LOCALE, adminMessages, adminTranslator } from "../i18n/admin";
import { setContentRepositories } from "../site/content";
import { setLaunchContent } from "./content-helpers";

// The Referrals list at `/admin/referrals` (F-13 screens 01 to 03).

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));

const texts = adminMessages.Admin;
const t = adminTranslator();
const updatedAt = "2026-12-01T00:00:00.000Z";

beforeEach(async () => {
  vi.stubEnv("ADMIN_EMAIL", "owner@example.com");
  vi.stubEnv("AUTH_SECRET", "secret-value-for-tests-only-0123456789");
  vi.stubEnv("AUTH_GOOGLE_ID", "google-client-id-value");
  vi.stubEnv("AUTH_GOOGLE_SECRET", "google-client-secret-value");
  vi.stubEnv("AUTH_URL", "https://wildcaninestudios.com");
  // The guard writes NEXTAUTH_URL; undone after each test.
  vi.stubEnv("NEXTAUTH_URL", undefined);
  vi.mocked(getServerSession).mockResolvedValue({
    user: { email: "owner@example.com", name: "Google Name" },
    expires: "2027-01-01",
  });
  await setLaunchContent();
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function renderInAdmin(page: Promise<ReactNode>) {
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      {await page}
    </NextIntlClientProvider>,
  );
}

async function store(
  referrers: readonly {
    id: string;
    name: string;
    code: string;
    sharePercent: number;
    active: boolean;
    earned?: number;
    paid?: number;
  }[],
) {
  const repositories = await setLaunchContent();
  for (const { earned, paid, ...fields } of referrers) {
    const put = await repositories.referrers.put({
      type: "referrer",
      contact: "contact@example.com",
      updatedAt,
      ...fields,
    });
    if (!put.ok) throw new Error("put referrer");
    if (earned !== undefined) {
      const added = await repositories.referralShares.append({
        type: "referralShare",
        id: `share-${fields.id}`,
        referrerId: fields.id,
        bookingId: `booking-${fields.id}`,
        amountCents: earned,
        earnedAt: updatedAt,
        updatedAt,
      });
      if (!added.ok) throw new Error("add share");
    }
    if (paid !== undefined) {
      const added = await repositories.payouts.append({
        type: "payout",
        id: `payout-${fields.id}`,
        referrerId: fields.id,
        amountCents: paid,
        paidAt: "2026-12-02",
        updatedAt,
      });
      if (!added.ok) throw new Error("add payout");
    }
  }
}

/** Each body row: its cells' values (the phone card's labels left out), then
 * the address the name opens. */
const rows = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => {
      const cells = [...row.children].map(
        (cell) => cell.lastChild?.textContent ?? "",
      );
      return `${cells.join(" | ")} ${row.querySelector("a")?.getAttribute("href") ?? ""}`;
    });

async function failingReferrers() {
  const repositories = await setLaunchContent();
  const failed = () =>
    Promise.resolve({
      ok: false as const,
      error: {
        code: "unavailable" as const,
        documentType: "referrer" as const,
      },
    });
  setContentRepositories({
    ...repositories,
    referrers: { get: failed, list: failed, put: failed },
  });
}

describe("F-13 AC-008 the referrals list", () => {
  it("F-13 AC-008 lists referrers in name order: name linking to the page, code, share, status text, earned, paid and owed", async () => {
    await store([
      {
        id: "b",
        name: "Test Groomer",
        code: "GROOMER-10",
        sharePercent: 10,
        active: true,
      },
      {
        id: "a",
        name: "Happy Tails Shelter",
        code: "HAPPYTAILS",
        sharePercent: 5,
        active: true,
        earned: 4275,
        paid: 2000,
      },
      {
        id: "c",
        name: "Maria L.",
        code: "MARIA15",
        sharePercent: 10,
        active: false,
        earned: 1710,
        paid: 1710,
      },
    ]);
    await renderInAdmin(ReferralsPage());
    expect(
      screen.getByRole("heading", { level: 1, name: texts.Sections.referrals }),
    ).toBeDefined();
    const table = screen.getByRole("table", {
      name: texts.Referrals.listTitle,
    });
    expect(
      [...table.querySelectorAll("thead th")].map((cell) => cell.textContent),
    ).toEqual(Object.values(texts.Referrals.columns));
    expect(rows()).toEqual([
      "Happy Tails Shelter | HAPPYTAILS | 5% | Active | $42.75 | $20.00 | $22.75 /admin/referrals/a",
      "Maria L. | MARIA15 | 10% | Turned off | $17.10 | $17.10 | $0.00 /admin/referrals/c",
      "Test Groomer | GROOMER-10 | 10% | Active | $0.00 | $0.00 | $0.00 /admin/referrals/b",
    ]);
    expect(screen.getByText(texts.Referrals.note)).toBeDefined();
    expect(referralsPage.metadata.title).toBe(
      t("Metadata.title", { page: texts.Sections.referrals }),
    );
  });

  it('F-13 AC-008 "Add a referrer" opens /admin/referrals/new', async () => {
    await store([
      { id: "a", name: "A", code: "AAAA", sharePercent: 5, active: true },
    ]);
    await renderInAdmin(ReferralsPage());
    expect(
      screen
        .getByRole("link", { name: texts.Referrals.add })
        .getAttribute("href"),
    ).toBe("/admin/referrals/new");
  });

  it("F-13 AC-008 with no referrers says so and still offers the add link", async () => {
    await renderInAdmin(ReferralsPage());
    expect(screen.getByText(texts.Referrals.empty)).toBeDefined();
    expect(screen.getByText(texts.Referrals.emptyHint)).toBeDefined();
    expect(screen.queryByRole("table")).toBeNull();
    expect(
      screen
        .getByRole("link", { name: texts.Referrals.add })
        .getAttribute("href"),
    ).toBe("/admin/referrals/new");
  });

  it("F-13 AC-008 Referrals is a built section: its shortcut opens /admin/referrals, not the not-available page", () => {
    expect(adminSections.find((s) => s.id === "referrals")).toEqual({
      id: "referrals",
      path: "/admin/referrals",
      built: true,
    });
  });
});

describe("F-13 AC-011 the referrers can't be read", () => {
  it("F-13 AC-011 shows the error in place of the list, with no data, and logs the type and code only", async () => {
    await failingReferrers();
    const logged = vi.spyOn(console, "error").mockReturnValue();
    await renderInAdmin(ReferralsPage());
    expect(screen.getByRole("alert").textContent).toBe(
      texts.Referrals.unavailable,
    );
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByText(texts.Referrals.empty)).toBeNull();
    expect(logged.mock.calls).toEqual([
      ["content read failed: referrer unavailable"],
    ]);
  });
});
