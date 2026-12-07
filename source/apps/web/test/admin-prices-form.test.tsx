import { CATALOG_TAG, type Repositories } from "@wcs/server";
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
import ServicesPage from "../app/admin/(frame)/services/page";
import * as pricingRoute from "../app/api/admin/pricing/route";
import * as orderRoute from "../app/api/admin/services/order/route";
import { UnsavedChangesProvider } from "../components/admin/form/unsaved-changes";
import { PRICES_URL } from "../components/admin/services/prices-form";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";
import { dollarsText } from "../site/format";
import { setLaunchContent } from "./content-helpers";

// The Prices and delivery form of `/admin/services` (F-11 screens 01, 03 and
// 13).

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  unstable_cache: (read: () => Promise<unknown>) => read,
}));

const texts = adminMessages.Admin;
const prices = texts.Services.prices;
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

async function renderServices() {
  const page: ReactNode = await ServicesPage();
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      <UnsavedChangesProvider>{page}</UnsavedChangesProvider>
    </NextIntlClientProvider>,
  );
}

const field = (label: string) =>
  screen.getByLabelText(label) as HTMLInputElement;

function type(label: string, value: string) {
  fireEvent.change(field(label), { target: { value } });
}

const values = () =>
  [prices.deposit, prices.extraPhoto, prices.deliveryDays].map(
    (label) => field(label).value,
  );

async function submit() {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: prices.save }));
  });
}

/** The fetch goes to the real admin routes, as the browser's would. */
function forwardToRoutes() {
  fetchMock.mockImplementation((url, init) => {
    const route = url === PRICES_URL ? pricingRoute : orderRoute;
    return route.PUT(
      new Request(`https://wildcaninestudios.com${String(url)}`, {
        ...init,
        headers: {
          origin: "https://wildcaninestudios.com",
          "content-type": "application/json",
        },
      }),
      {},
    );
  });
}

const storedSettings = async () => {
  const stored = await repositories.pricingSettings.get();
  if (!stored.ok || stored.value === null) {
    throw new Error("no pricing settings");
  }
  return stored.value;
};

/** The texts an element's `aria-describedby` names. */
const description = (element: HTMLElement) =>
  (element.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent);

describe("F-11 AC-017 the Prices and delivery form", () => {
  it("F-11 AC-017 is filled with the stored deposit, extra photo price and delivery time", async () => {
    await renderServices();
    expect(
      screen.getByRole("heading", { level: 2, name: prices.title }),
    ).toBeTruthy();
    expect(screen.getByRole("form", { name: prices.title })).toBeTruthy();
    expect(values()).toEqual(["20.00", "10.00", "7"]);
  });

  it("F-11 AC-017 gives each field its label, its format hint and its note", async () => {
    await renderServices();
    expect(description(field(prices.deposit))).toEqual([
      "At least $1.00",
      "Paid when a booking is approved, credited to the order.",
    ]);
    expect(description(field(prices.extraPhoto))).toEqual(["At least $1.00"]);
    expect(description(field(prices.deliveryDays))).toEqual([
      "Whole number",
      "Photos are delivered within this many days of the session. Holiday minis use their own delivery date.",
    ]);
    expect(screen.getAllByText(prices.currency)).toHaveLength(2);
    expect(screen.getByText(prices.days)).toBeTruthy();
  });

  it.each([
    [2000, "20.00"],
    [1250, "12.50"],
    [100, "1.00"],
    [125000, "1250.00"],
  ])("F-11 AC-017 shows %i cents in a field as %s", (cents, shown) => {
    expect(dollarsText(cents)).toBe(shown);
  });

  it("F-11 AC-017 refuses an amount that is not whole cents", () => {
    expect(() => dollarsText(1.5)).toThrow(
      "dollarsText: 1.5 is not a whole number of cents",
    );
  });
});

describe("F-11 AC-018 saving the prices and delivery", () => {
  it('F-11 AC-018 sends the three values, keeps every other setting and shows "Saved…"', async () => {
    forwardToRoutes();
    const before = await storedSettings();
    await renderServices();
    type(prices.deposit, "25.00");
    type(prices.deliveryDays, "6");
    await submit();
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(PRICES_URL);
    expect(init?.method).toBe("PUT");
    expect(JSON.parse(String(init?.body))).toEqual({
      deposit: "25.00",
      extraPhoto: "10.00",
      deliveryDays: 6,
    });
    const after = await storedSettings();
    expect(after).toEqual({
      ...before,
      depositCents: 2500,
      deliveryDays: 6,
      updatedAt: after.updatedAt,
    });
    expect(vi.mocked(revalidateTag)).toHaveBeenCalledWith(CATALOG_TAG, {
      expire: 0,
    });
    expect(screen.getByRole("status").textContent).toBe(texts.Form.saved);
    expect(values()).toEqual(["25.00", "10.00", "6"]);
  });

  it('F-11 AC-018 "Saved…" goes once a value is typed again', async () => {
    forwardToRoutes();
    await renderServices();
    type(prices.extraPhoto, "12");
    await submit();
    expect(values()).toEqual(["20.00", "12.00", "7"]);
    expect(screen.getByRole("status").textContent).toBe(texts.Form.saved);
    type(prices.extraPhoto, "13.00");
    expect(screen.queryByRole("status")).toBeNull();
  });
});

describe("F-11 AC-019 a refused value", () => {
  it.each([
    [prices.deposit, "", texts.Errors.invalid_amount],
    [prices.deposit, "20,00", texts.Errors.invalid_amount],
    [prices.deposit, "20.005", texts.Errors.invalid_amount],
    [prices.deposit, "$20", texts.Errors.invalid_amount],
    [prices.extraPhoto, "0.99", texts.Errors.below_minimum],
    [prices.extraPhoto, "ten", texts.Errors.invalid_amount],
    [prices.deliveryDays, "0", texts.Errors.invalid_days],
    [prices.deliveryDays, "1.5", texts.Errors.invalid_days],
    [prices.deliveryDays, "", texts.Errors.invalid_days],
  ])(
    'F-11 AC-019 %s "%s" is shown by its field, gets focus and saves nothing',
    async (label, typed, message) => {
      forwardToRoutes();
      const before = await storedSettings();
      await renderServices();
      type(label, typed);
      await submit();
      const input = field(label);
      expect(input.getAttribute("aria-invalid")).toBe("true");
      expect(description(input)).toContain(message);
      expect(document.activeElement).toBe(input);
      expect(screen.getByRole("alert").textContent).toBe(
        `Please fix 1 field: ${label}.`,
      );
      expect(input.value).toBe(typed);
      expect(await storedSettings()).toEqual(before);
      expect(revalidateTag).not.toHaveBeenCalled();
      expect(screen.queryByText(texts.Form.saved)).toBeNull();
    },
  );

  it("F-11 AC-019 a deposit above a service's price after the referral discount names the first such service and its discounted price", async () => {
    forwardToRoutes();
    const before = await storedSettings();
    await renderServices();
    type(prices.deposit, "95.00");
    type(prices.extraPhoto, "12.00");
    await submit();
    const deposit = field(prices.deposit);
    expect(deposit.getAttribute("aria-invalid")).toBe("true");
    expect(description(deposit)).toContain(
      "The deposit can't be more than Holiday mini's price after the referral discount ($90.00).",
    );
    expect(document.activeElement).toBe(deposit);
    expect(screen.getByRole("alert").textContent).toBe(
      "Please fix 1 field: Deposit.",
    );
    expect(values()).toEqual(["95.00", "12.00", "7"]);
    expect(await storedSettings()).toEqual(before);
  });

  it("F-11 AC-019 a refusal naming a service the page does not know shows the form's message", async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json(
        {
          error: "price_below_deposit",
          path: ["services", "puppy-portrait", "priceCents"],
        },
        { status: 400 },
      ),
    );
    await renderServices();
    type(prices.deposit, "95.00");
    await submit();
    expect(screen.getByRole("alert").textContent).toBe(
      texts.Errors.invalid_input,
    );
    expect(field(prices.deposit).getAttribute("aria-invalid")).toBeNull();
    expect(field(prices.deposit).value).toBe("95.00");
    expect(screen.queryByText(texts.Form.saved)).toBeNull();
  });
});

describe("F-11 AC-020 failures and the saving state", () => {
  it.each([
    ["unavailable", 503],
    ["not_found", 404],
  ])(
    'F-11 AC-020 a %s answer shows "Couldn\'t save…" above the button and keeps the typed values',
    async (error, status) => {
      fetchMock.mockResolvedValueOnce(Response.json({ error }, { status }));
      await renderServices();
      type(prices.deposit, "25.00");
      type(prices.deliveryDays, "6");
      await submit();
      const alert = screen.getByRole("alert");
      expect(alert.textContent).toBe(texts.Form.failed);
      expect(
        alert.compareDocumentPosition(
          screen.getByRole("button", { name: prices.save }),
        ) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(values()).toEqual(["25.00", "10.00", "6"]);
      expect(screen.queryByText(texts.Form.saved)).toBeNull();
    },
  );

  it("F-11 AC-020 a network failure shows the same message", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("offline"));
    await renderServices();
    type(prices.deposit, "25.00");
    await submit();
    expect(screen.getByRole("alert").textContent).toBe(texts.Form.failed);
    expect(field(prices.deposit).value).toBe("25.00");
  });

  it('F-11 AC-020 while saving the button is disabled and says "Saving…"', async () => {
    let finish: (response: Response) => void = () => undefined;
    fetchMock.mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        finish = resolve;
      }),
    );
    await renderServices();
    type(prices.deposit, "25.00");
    fireEvent.click(screen.getByRole("button", { name: prices.save }));
    const saving = screen.getByRole("button", { name: texts.Form.saving });
    expect((saving as HTMLButtonElement).disabled).toBe(true);
    await act(async () => {
      finish(Response.json({ error: "unavailable" }, { status: 503 }));
    });
    expect(
      (screen.getByRole("button", { name: prices.save }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);
  });
});

describe("F-11 AC-025 leaving the Prices and delivery form", () => {
  it("F-11 AC-025 a service's name link and Add a service ask only while prices are unsaved", async () => {
    await renderServices();
    const name = screen.getByRole("link", { name: "Gotcha Day" });
    fireEvent.click(name);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    type(prices.deposit, "25.00");
    fireEvent.click(name);
    expect(screen.getByRole("alertdialog").textContent).toContain(
      texts.Unsaved.title,
    );
    fireEvent.click(screen.getByRole("button", { name: texts.Unsaved.stay }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(field(prices.deposit).value).toBe("25.00");
    fireEvent.click(screen.getByRole("link", { name: texts.Services.add }));
    expect(screen.getByRole("alertdialog")).toBeTruthy();
  });

  it("F-11 AC-025 closing or reloading the tab triggers the browser's prompt only while edits are unsaved", async () => {
    forwardToRoutes();
    const unload = () => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    await renderServices();
    expect(unload()).toBe(false);
    type(prices.deliveryDays, "6");
    expect(unload()).toBe(true);
    await submit();
    expect(unload()).toBe(false);
  });

  it("F-11 AC-015 AC-025 saving the order keeps the typed prices, still unsaved", async () => {
    forwardToRoutes();
    await renderServices();
    type(prices.deposit, "25.00");
    type(prices.deliveryDays, "6");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Move Standard up" }));
    });
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "/api/admin/services/order",
    ]);
    expect(screen.getByRole("status").textContent).toBe(
      texts.Services.orderSaved,
    );
    expect(values()).toEqual(["25.00", "10.00", "6"]);
    fireEvent.click(screen.getByRole("link", { name: "Gotcha Day" }));
    expect(screen.getByRole("alertdialog")).toBeTruthy();
  });
});
