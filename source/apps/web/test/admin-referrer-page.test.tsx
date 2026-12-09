import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import type {
  PayoutDocument,
  ReferralShareDocument,
  ReferrerDocument,
} from "@wcs/core";
import { createMemoryRepositories, type Repositories } from "@wcs/server";
import { notFound } from "next/navigation";
import { getServerSession } from "next-auth/next";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ReferrerDetailPage from "../app/admin/(frame)/referrals/[id]/page";
import * as referrerRoute from "../app/api/admin/referrals/[id]/route";
import { UnsavedChangesProvider } from "../components/admin/form/unsaved-changes";
import { ADDED_QUERY } from "../components/admin/referrals/referral-paths";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";
import { setContentRepositories } from "../site/content";

// A referrer's page at `/admin/referrals/<id>` (F-13 screens 06 and 07).

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  unstable_cache: (read: () => Promise<unknown>) => read,
}));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

const texts = adminMessages.Admin.Referrals;
const form = texts.form;
const detail = texts.detail;
const fetchMock = vi.fn<typeof fetch>();
const at = "2026-12-08T10:00:00.000Z";
let repositories: Repositories;

const referrer: ReferrerDocument = {
  id: "r1",
  type: "referrer",
  name: "Happy Tails Shelter",
  contact: "hello@happytails.example",
  code: "HAPPYTAILS",
  sharePercent: 5,
  active: true,
  updatedAt: at,
};

const share = (
  bookingId: string,
  amountCents: number,
  earnedAt: string,
): ReferralShareDocument => ({
  id: `share-${bookingId}`,
  type: "referralShare",
  referrerId: "r1",
  bookingId,
  amountCents,
  earnedAt,
  updatedAt: earnedAt,
});

const payout: PayoutDocument = {
  id: "p1",
  type: "payout",
  referrerId: "r1",
  amountCents: 2000,
  paidAt: "2026-12-20",
  note: "Bank transfer",
  updatedAt: at,
};

function referredBookings(
  bookings: readonly {
    id: string;
    status: string;
    requestedAt: string;
    serviceName: string;
  }[],
): Repositories["referredBookings"] {
  return {
    listByReferrer: async () => ({
      ok: true,
      value: bookings as never,
    }),
  };
}

beforeEach(() => {
  vi.stubEnv("ADMIN_EMAIL", "owner@example.com");
  vi.stubEnv("AUTH_SECRET", "secret-value-for-tests-only-0123456789");
  vi.stubEnv("AUTH_GOOGLE_ID", "google-client-id-value");
  vi.stubEnv("AUTH_GOOGLE_SECRET", "google-client-secret-value");
  vi.stubEnv("AUTH_URL", "https://wildcaninestudios.com");
  vi.stubEnv("NEXTAUTH_URL", undefined);
  vi.mocked(getServerSession).mockResolvedValue({
    user: { email: "owner@example.com", name: "Google Name" },
    expires: "2027-01-01",
  });
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  repositories = createMemoryRepositories();
  setContentRepositories(repositories);
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function seed() {
  await repositories.referrers.put(referrer);
  await repositories.referralShares.append(share("b1", 1575, at));
  await repositories.referralShares.append(
    share("b2", 2700, "2026-11-29T18:00:00.000Z"),
  );
  await repositories.payouts.append(payout);
  repositories = {
    ...repositories,
    referredBookings: referredBookings([
      {
        id: "b1",
        status: "closed",
        requestedAt: "2026-11-02T15:00:00.000Z",
        serviceName: "Family session",
      },
      {
        id: "b3",
        status: "cancelled_by_client",
        requestedAt: "2026-11-10T03:30:00.000Z",
        serviceName: "Pet portrait",
      },
      {
        id: "b4",
        status: "requested",
        requestedAt: "2026-12-01T18:00:00.000Z",
        serviceName: "Holiday mini session",
      },
    ]),
  };
  setContentRepositories(repositories);
}

async function show(id = "r1", added = false) {
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      <UnsavedChangesProvider>
        {await ReferrerDetailPage({
          params: Promise.resolve({ id }),
          searchParams: Promise.resolve(added ? { [ADDED_QUERY]: "1" } : {}),
        })}
      </UnsavedChangesProvider>
    </NextIntlClientProvider>,
  );
}

const input = (label: string) =>
  screen.getByLabelText(label) as HTMLInputElement;

const totalOf = (label: string) =>
  screen.getByText(label, { selector: "dt" }).nextElementSibling?.textContent;

describe("F-13 AC-009 the referrer's page", () => {
  it("F-13 AC-009 shows the name, status and the earned, paid and owed totals", async () => {
    await seed();
    await show();
    expect(
      screen.getByRole("heading", { level: 1, name: referrer.name }),
    ).toBeTruthy();
    expect(screen.getByText(texts.status.active)).toBeTruthy();
    expect(totalOf(texts.columns.earned)).toBe("$42.75");
    expect(totalOf(texts.columns.paid)).toBe("$20.00");
    expect(totalOf(texts.columns.owed)).toBe("$22.75");
  });

  it("F-13 AC-009 lists shares and payouts newest first, bookings without any client detail", async () => {
    await seed();
    await show();
    const tables = screen.getAllByRole("table");
    expect(tables).toHaveLength(3);
    const rows = (table: HTMLElement) =>
      within(table)
        .getAllByRole("row")
        .slice(1)
        .map((row) => row.textContent);
    expect(rows(tables[0] as HTMLElement)).toEqual([
      `Dec 1, 2026Holiday mini session${detail.status.requested}${detail.bookings.notEarned}`,
      `Nov 9, 2026Pet portrait${detail.status.cancelled_by_client}${detail.bookings.noShare}`,
      `Nov 2, 2026Family session${detail.status.closed}$15.75`,
    ]);
    expect(rows(tables[1] as HTMLElement)).toEqual([
      "Family session, Nov 2, 2026Dec 8, 2026$15.75",
      "Nov 29, 2026$27.00",
    ]);
    expect(rows(tables[2] as HTMLElement)).toEqual([
      "Dec 20, 2026Bank transfer$20.00",
    ]);
  });

  it("F-13 AC-009 says each empty list is empty and shows $0.00 totals", async () => {
    await repositories.referrers.put(referrer);
    await show();
    for (const message of [
      detail.bookings.empty,
      detail.shares.empty,
      detail.payouts.empty,
    ]) {
      expect(screen.getByText(message)).toBeTruthy();
    }
    expect(screen.queryAllByRole("table")).toHaveLength(0);
    expect(totalOf(texts.columns.owed)).toBe("$0.00");
  });

  it("F-13 AC-009 answers 404 for an unknown id", async () => {
    await expect(show("nobody")).rejects.toThrow("NEXT_NOT_FOUND");
    expect(vi.mocked(notFound)).toHaveBeenCalled();
  });

  it("F-13 AC-012 says the referrer was added after the add form", async () => {
    await repositories.referrers.put(referrer);
    await show("r1", true);
    expect(screen.getByText(form.added)).toBeTruthy();
  });
});

describe("F-13 AC-010 nothing earned and amounts that cannot be added", () => {
  it("F-13 AC-010 shows the message in place of the totals and no amount", async () => {
    await seed();
    await repositories.referralShares.append(share("b9", 1.5, at));
    await show();
    expect(screen.getByText(detail.cannotCompute)).toBeTruthy();
    expect(screen.queryByText(/\$/)).toBeNull();
    expect(screen.queryAllByRole("table")).toHaveLength(0);
  });
});

describe("F-13 AC-011 an unreadable store", () => {
  it("F-13 AC-011 shows the error and no data", async () => {
    await seed();
    setContentRepositories({
      ...repositories,
      referrers: {
        ...repositories.referrers,
        get: async () => {
          throw new Error("down");
        },
      },
    });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    await show();
    expect(screen.getByText(texts.unavailable)).toBeTruthy();
    expect(screen.queryByText(referrer.name)).toBeNull();
    expect(screen.queryAllByRole("table")).toHaveLength(0);
  });
});

function forwardToRoute() {
  fetchMock.mockImplementation((url, init) =>
    referrerRoute.PUT(
      new Request(`https://wildcaninestudios.com${String(url)}`, {
        ...init,
        headers: {
          origin: "https://wildcaninestudios.com",
          "content-type": "application/json",
        },
      }),
      { params: Promise.resolve({ id: "r1" }) },
    ),
  );
}

describe("F-13 AC-014 the filled form", () => {
  it("F-13 AC-014 holds the stored values and saves them with Saved.", async () => {
    await seed();
    forwardToRoute();
    await show();
    expect(input(form.name).value).toBe(referrer.name);
    expect(input(form.code).value).toBe("HAPPYTAILS");
    expect(input(form.sharePercent).value).toBe("5");
    expect(input(form.active).checked).toBe(true);
    fireEvent.change(input(form.name), { target: { value: "Happy Tails" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: form.save }));
    });
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/admin/referrals/r1");
    expect(screen.getByText(form.saved)).toBeTruthy();
    const stored = await repositories.referrers.get("r1");
    expect(stored.ok && stored.value?.name).toBe("Happy Tails");
  });

  it("F-13 AC-014 shows the turned-off note when Active is ticked off", async () => {
    await seed();
    await show();
    expect(screen.queryByText(form.offNote)).toBeNull();
    fireEvent.click(input(form.active));
    expect(screen.getByText(form.offNote)).toBeTruthy();
  });

  it("F-13 AC-014 shows the share note when the share changes and keeps shares earned", async () => {
    await seed();
    forwardToRoute();
    await show();
    expect(screen.queryByText(form.shareNote)).toBeNull();
    fireEvent.change(input(form.sharePercent), { target: { value: "8" } });
    expect(screen.getByText(form.shareNote)).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: form.save }));
    });
    expect(totalOf(texts.columns.earned)).toBe("$42.75");
    const stored = await repositories.referrers.get("r1");
    expect(stored.ok && stored.value?.sharePercent).toBe(8);
  });
});
