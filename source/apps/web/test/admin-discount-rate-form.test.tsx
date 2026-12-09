import type { Repositories } from "@wcs/server";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { getServerSession } from "next-auth/next";
import { revalidateTag } from "next/cache";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ReferralsPage from "../app/admin/(frame)/referrals/page";
import * as rateRoute from "../app/api/admin/referrals/rate/route";
import { RATE_URL } from "../components/admin/referrals/discount-rate-form";
import { UnsavedChangesProvider } from "../components/admin/form/unsaved-changes";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";
import { setLaunchContent } from "./content-helpers";

// The Discount rate form of `/admin/referrals` (F-13 screens 01 and 08).

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  unstable_cache: (read: () => Promise<unknown>) => read,
}));

const rate = adminMessages.Admin.Referrals.rate;
const fetchMock = vi.fn<typeof fetch>();
let repositories: Repositories;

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
  vi.mocked(revalidateTag).mockClear();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  repositories = await setLaunchContent();
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function renderPage() {
  const page: ReactNode = await ReferralsPage();
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      <UnsavedChangesProvider>{page}</UnsavedChangesProvider>
    </NextIntlClientProvider>,
  );
}

const field = () => screen.getByLabelText(rate.label) as HTMLInputElement;
const type = (value: string) =>
  fireEvent.change(field(), { target: { value } });

async function submit() {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: rate.save }));
  });
}

/** Whether leaving the page now would get the browser's own prompt. */
function promptsOnUnload(): boolean {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

/** The fetch goes to the real admin route, as the browser's would. */
function forwardToRoute() {
  fetchMock.mockImplementation((url, init) =>
    rateRoute.PUT(
      new Request(`https://wildcaninestudios.com${String(url)}`, {
        ...init,
        headers: {
          origin: "https://wildcaninestudios.com",
          "content-type": "application/json",
        },
      }),
      {},
    ),
  );
}

const storedPercent = async () => {
  const stored = await repositories.pricingSettings.get();
  if (!stored.ok || stored.value === null) throw new Error("no settings");
  return stored.value.referralDiscountPercent;
};

describe("F-13 AC-020 the discount rate form", () => {
  it("F-13 AC-020 shows the stored rate in a labelled percent field with the note", async () => {
    await renderPage();
    expect(screen.getByRole("form", { name: rate.title })).toBeTruthy();
    expect(field().value).toBe("10");
    expect(field().getAttribute("aria-describedby")).toBe(
      "admin-field-referralDiscountPercent-note",
    );
    expect(
      document.getElementById("admin-field-referralDiscountPercent-note")
        ?.textContent,
    ).toBe(rate.note);
  });

  it("F-13 AC-020 saves the new rate and says so", async () => {
    forwardToRoute();
    await renderPage();
    type("15");
    await submit();
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0]?.[0]).toBe(RATE_URL);
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      percent: 15,
    });
    expect(await storedPercent()).toBe(15);
    expect(screen.getByText(rate.saved)).toBeTruthy();
    expect(field().value).toBe("15");
  });

  it("F-13 AC-020 shows Saving… and disables Save while the request runs", async () => {
    let finish: (response: Response) => void = () => undefined;
    fetchMock.mockReturnValue(
      new Promise<Response>((resolve) => {
        finish = resolve;
      }),
    );
    await renderPage();
    type("12");
    await submit();
    const button = screen.getByRole("button", {
      name: adminMessages.Admin.Form.saving,
    }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    await act(async () => {
      finish(Response.json({ referralDiscountPercent: 12 }));
    });
    expect(screen.getByRole("button", { name: rate.save })).toBeTruthy();
  });
});

describe("F-13 AC-021 a refused rate", () => {
  it.each(["", "abc", "12.5", "-1", "51"])(
    "F-13 AC-021 shows the message by the field for %j, keeps the value, focuses it and saves nothing",
    async (value) => {
      forwardToRoute();
      await renderPage();
      type(value);
      await submit();
      expect(screen.getByText(rate.invalidPercent)).toBeTruthy();
      expect(field().getAttribute("aria-invalid")).toBe("true");
      expect(field().value).toBe(value);
      expect(document.activeElement).toBe(field());
      expect(await storedPercent()).toBe(10);
      expect(screen.queryByText(rate.saved)).toBeNull();
    },
  );

  it("F-13 AC-021 names the first service whose price after the discount would not cover the deposit", async () => {
    forwardToRoute();
    const services = await repositories.services.list();
    if (!services.ok) throw new Error("services");
    const first = [...services.value].sort(
      (a, b) => a.sortOrder - b.sortOrder,
    )[0];
    if (first === undefined) throw new Error("no service");
    const settings = await repositories.pricingSettings.get();
    if (!settings.ok || settings.value === null) throw new Error("settings");
    // The deposit equals the price: any discount falls below it.
    const put = await repositories.pricingSettings.put({
      ...settings.value,
      depositCents: first.priceCents,
    });
    if (!put.ok) throw new Error("put");
    await renderPage();
    type("20");
    await submit();
    const deposit = `$${(first.priceCents / 100).toFixed(2)}`;
    expect(
      screen.getByText(
        `At that rate, ${first.name.en}'s price after the discount would not cover the ${deposit} deposit.`,
      ),
    ).toBeTruthy();
    expect(field().getAttribute("aria-invalid")).toBe("true");
    expect(field().value).toBe("20");
    expect(await storedPercent()).toBe(10);
  });

  it("F-13 AC-021 shows Couldn't save when the request fails, keeping the value", async () => {
    fetchMock.mockRejectedValue(new Error("offline"));
    await renderPage();
    type("20");
    await submit();
    expect(screen.getByText(adminMessages.Admin.Form.failed)).toBeTruthy();
    expect(field().value).toBe("20");
  });
});

describe("F-13 AC-016 the leave warning", () => {
  it("F-13 AC-016 prompts on unload only while the rate has unsaved edits", async () => {
    await renderPage();
    expect(promptsOnUnload()).toBe(false);
    type("11");
    expect(promptsOnUnload()).toBe(true);
    type("10");
    expect(promptsOnUnload()).toBe(false);
  });

  it("F-13 AC-016 is clean again after the rate is saved", async () => {
    forwardToRoute();
    await renderPage();
    type("11");
    await submit();
    expect(promptsOnUnload()).toBe(false);
  });
});
