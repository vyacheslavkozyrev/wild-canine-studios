import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import type { ReferrerDocument } from "@wcs/core";
import { createMemoryRepositories, type Repositories } from "@wcs/server";
import { getServerSession } from "next-auth/next";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ReferrerDetailPage from "../app/admin/(frame)/referrals/[id]/page";
import * as payoutsRoute from "../app/api/admin/referrals/[id]/payouts/route";
import { UnsavedChangesProvider } from "../components/admin/form/unsaved-changes";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";
import { setContentRepositories } from "../site/content";

// Recording a payout on a referrer's page (F-13 screens 06, 07 and 09).

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  unstable_cache: (read: () => Promise<unknown>) => read,
}));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), refresh }),
}));

const payout = adminMessages.Admin.Referrals.payout;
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
  // 21:00 on Dec 20 in Chicago, already Dec 21 in UTC.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-21T03:00:00Z") });
  refresh.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  repositories = createMemoryRepositories();
  setContentRepositories(repositories);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function seed(earnedCents: number) {
  await repositories.referrers.put(referrer);
  if (earnedCents > 0) {
    await repositories.referralShares.append({
      id: "share-b1",
      type: "referralShare",
      referrerId: "r1",
      bookingId: "b1",
      amountCents: earnedCents,
      earnedAt: at,
      updatedAt: at,
    });
  }
}

async function show() {
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      <UnsavedChangesProvider>
        {await ReferrerDetailPage({
          params: Promise.resolve({ id: "r1" }),
          searchParams: Promise.resolve({}),
        })}
      </UnsavedChangesProvider>
    </NextIntlClientProvider>,
  );
}

const input = (label: string) =>
  screen.getByLabelText(
    new RegExp(`^${label.replace(/[()$]/g, "\\$&")}`),
  ) as HTMLInputElement;
const type = (label: string, value: string) =>
  fireEvent.change(input(label), { target: { value } });
const record = () => screen.getByRole("button", { name: /Record|Saving/ });

/** The fetch goes to the real payouts route, as the browser's would. */
function forwardToRoute() {
  fetchMock.mockImplementation((url, init) =>
    payoutsRoute.POST(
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

async function submit() {
  await act(async () => {
    fireEvent.click(record());
  });
}

const stored = async () => {
  const all = await repositories.payouts.listByReferrer("r1");
  if (!all.ok) throw new Error("payouts");
  return all.value;
};

describe("F-13 AC-017 the payout form", () => {
  it("F-13 AC-017 shows today's Chicago date, the owed hint and no edit control", async () => {
    await seed(2275);
    await show();
    expect(screen.getByRole("form", { name: payout.title })).toBeTruthy();
    expect(input(payout.date).value).toBe("2026-12-20");
    expect(input(payout.amount).value).toBe("");
    expect(screen.getByText("Up to $22.75.")).toBeTruthy();
    expect(screen.getByText(payout.immutable)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /edit|delete/i })).toBeNull();
  });

  it("F-13 AC-017 records a payout, says so, clears the amount and refreshes the page", async () => {
    await seed(2275);
    forwardToRoute();
    await show();
    type(payout.amount, "20.00");
    type(payout.note, "Bank transfer");
    await submit();
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "/api/admin/referrals/r1/payouts",
    );
    expect(screen.getByText(payout.recorded)).toBeTruthy();
    expect(input(payout.amount).value).toBe("");
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(await stored()).toMatchObject([
      { amountCents: 2000, paidAt: "2026-12-20", note: "Bank transfer" },
    ]);
  });

  it("F-13 AC-017 replaces the form with Nothing is owed. when owed is 0", async () => {
    await seed(0);
    await show();
    expect(screen.getByText(payout.none)).toBeTruthy();
    expect(screen.queryByRole("form", { name: payout.title })).toBeNull();
    expect(screen.queryByRole("button", { name: payout.record })).toBeNull();
  });
});

describe("F-13 AC-018 refused values", () => {
  it.each([
    ["", "Enter an amount in dollars"],
    ["abc", "Enter an amount in dollars"],
    ["1.234", "Enter an amount in dollars"],
    ["0", "Enter at least $1.00."],
  ])("F-13 AC-018 refuses the amount %j next to its field", async (value) => {
    await seed(2275);
    forwardToRoute();
    await show();
    type(payout.amount, value);
    await submit();
    expect(input(payout.amount).getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(input(payout.amount));
    expect(await stored()).toHaveLength(0);
  });

  it("F-13 AC-018 refuses more than is owed, naming the owed amount", async () => {
    await seed(2275);
    forwardToRoute();
    await show();
    type(payout.amount, "22.76");
    await submit();
    expect(
      screen.getAllByText("That is more than the $22.75 owed.").length,
    ).toBeGreaterThan(0);
    expect(input(payout.amount).value).toBe("22.76");
    expect(await stored()).toHaveLength(0);
  });

  it("F-13 AC-018 refuses an impossible date and keeps the typed values", async () => {
    await seed(2275);
    forwardToRoute();
    await show();
    type(payout.date, "2026-02-30");
    type(payout.amount, "5.00");
    await submit();
    expect(screen.getAllByText(payout.errors.date).length).toBeGreaterThan(0);
    expect(document.activeElement).toBe(input(payout.date));
    expect(input(payout.amount).value).toBe("5.00");
    expect(await stored()).toHaveLength(0);
  });
});

describe("F-13 AC-019 one press records one payout", () => {
  it("F-13 AC-019 disables Record and says Saving… while the request runs", async () => {
    await seed(2275);
    let answer: (response: Response) => void = () => undefined;
    fetchMock.mockImplementation(
      () => new Promise<Response>((resolve) => (answer = resolve)),
    );
    await show();
    type(payout.amount, "5.00");
    await act(async () => {
      fireEvent.click(record());
    });
    const button = record() as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.textContent).toBe("Saving…");
    await act(async () => {
      fireEvent.click(button);
      fireEvent.submit(screen.getByRole("form", { name: payout.title }));
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(async () => {
      answer(Response.json({}, { status: 201 }));
    });
  });

  it("F-13 AC-019 shows Couldn't save. Please try again. and keeps the values on a failure", async () => {
    await seed(2275);
    fetchMock.mockResolvedValue(
      Response.json({ error: "unavailable" }, { status: 503 }),
    );
    await show();
    type(payout.amount, "5.00");
    type(payout.note, "Cash");
    await submit();
    expect(screen.getByText(adminMessages.Admin.Form.failed)).toBeTruthy();
    expect(input(payout.amount).value).toBe("5.00");
    expect(input(payout.note).value).toBe("Cash");
    expect((record() as HTMLButtonElement).disabled).toBe(false);
  });
});

describe("F-13 AC-016 the leave prompt", () => {
  it("F-13 AC-016 asks before unload only when the payout form has edits", async () => {
    await seed(2275);
    await show();
    const prompts = () => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(prompts()).toBe(false);
    type(payout.amount, "5.00");
    expect(prompts()).toBe(true);
  });
});
