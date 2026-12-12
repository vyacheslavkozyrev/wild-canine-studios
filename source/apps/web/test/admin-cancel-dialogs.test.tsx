import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { BookingDetail } from "@wcs/server";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RequestPage } from "../components/admin/bookings/request-page";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";

// The cancellation dialogs and the refund retry (F-16 screens 08 to 11).

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), refresh }),
}));

const d = adminMessages.Admin.Bookings.cancelDialog;
const fetchMock = vi.fn<typeof fetch>();
const at = "2026-12-10T22:12:00.000Z";
const now = "2026-12-11T22:30:00.000Z";

function detail(
  status: "confirmed",
  payments: BookingDetail["payments"] = [],
): BookingDetail {
  return {
    booking: {
      id: "b1",
      createdAt: at,
      status,
      language: "en",
      serviceName: "Standard",
      client: { name: "Maya Miller", email: "maya@example.com", phone: "1" },
      pets: [{ name: "Biscuit", breed: "Lab", age: "3" }],
      childrenFirstNames: [],
      location: "Park",
      preferredChoices: [{ date: "2027-01-10", band: "morning" }],
      overdue: false,
      terms: {
        serviceId: "s1",
        name: { en: "Standard", es: "Estándar" },
        sessionMinutes: 60,
        photoCount: 15,
        priceCents: 25000,
        depositCents: 2000,
        extraPhotoCents: 1500,
        referralDiscountPercent: 0,
        deliveryDays: 14,
      },
    },
    payments,
    actions: [
      { action: "cancelByClient", enabled: true },
      { action: "cancelByStudio", enabled: true },
    ],
    signers: [],
    releaseSummary: "1 of 1 signed",
    copyLinks: {},
    depositWaitHours: 48,
  };
}

function renderPage(
  payments: BookingDetail["payments"] = [],
  paymentsConfigured = true,
) {
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      <RequestPage
        detail={detail("confirmed", payments)}
        now={now}
        paymentsConfigured={paymentsConfigured}
      />
    </NextIntlClientProvider>,
  );
}

const reply = (status: number, body: unknown) =>
  Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );

const studioButton = () =>
  screen.getByRole("button", {
    name: /Cancel by the studio…|Try the refund again…/,
  });
const clientButton = () =>
  screen.getByRole("button", { name: "Cancel by the client…" });
const noteField = () =>
  screen.getByLabelText(/Note for yourself/) as HTMLTextAreaElement;
const submit = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
  refresh.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("F-16 AC-030 AC-031 the two dialogs", () => {
  it("F-16 AC-030 the client's dialog names that the deposit is kept", () => {
    renderPage();
    expect(
      screen.getByText("Client: deposit kept · Studio: refunded"),
    ).toBeTruthy();
    fireEvent.click(clientButton());
    const dialog = screen.getByRole("dialog");
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    const title = screen.getByText("Record a cancellation by the client?");
    expect(dialog.getAttribute("aria-labelledby")).toBe(title.id);
    expect(
      screen.getByText("The $20.00 deposit is kept. Nothing is refunded.")
        .tagName,
    ).toBe("STRONG");
    expect(screen.getByText(d.clientEmail)).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Record cancellation" }),
    ).toBeTruthy();
    expect(document.activeElement).toBe(noteField());
  });

  it("F-16 AC-031 the studio's dialog names the refund in full", () => {
    renderPage();
    fireEvent.click(studioButton());
    expect(screen.getByText("Cancel by the studio?")).toBeTruthy();
    expect(
      screen.getByText(
        "The deposit of $20.00 is refunded in full through Stripe.",
      ).tagName,
    ).toBe("STRONG");
    expect(screen.getByText(d.studioEmail)).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Refund and cancel" }),
    ).toBeTruthy();
  });

  it("F-16 AC-034 the note counts to 500 and is capped", () => {
    renderPage();
    fireEvent.click(clientButton());
    expect(noteField().maxLength).toBe(500);
    expect(screen.getByText("0 / 500")).toBeTruthy();
    fireEvent.change(noteField(), { target: { value: "Unwell" } });
    expect(screen.getByText("6 / 500")).toBeTruthy();
  });

  it("F-16 AC-034 Keep the booking, Escape and the page behind close without a request and return focus", () => {
    renderPage();
    for (const close of [
      () => submit("Keep the booking"),
      () => fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" }),
    ]) {
      const opener = studioButton();
      opener.focus();
      fireEvent.click(opener);
      expect(screen.getByRole("dialog")).toBeTruthy();
      close();
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(document.activeElement).toBe(opener);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("F-16 AC-034 Tab and Shift+Tab stay inside the dialog", () => {
    renderPage();
    fireEvent.click(clientButton());
    const dialog = screen.getByRole("dialog");
    const confirm = screen.getByRole("button", { name: "Record cancellation" });
    confirm.focus();
    fireEvent.keyDown(dialog, { key: "Tab" });
    expect(document.activeElement).toBe(noteField());
    fireEvent.keyDown(dialog, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(confirm);
  });

  it("F-16 AC-031 the studio cancel is disabled with its reason when payments are not set up", () => {
    renderPage([], false);
    const button = screen.getByRole("button", {
      name: "Cancel by the studio…",
    });
    expect(button).toHaveProperty("disabled", true);
    expect(screen.getByText(d.studioDisabledReason)).toBeTruthy();
    expect(clientButton()).toHaveProperty("disabled", false);
  });
});

describe("F-16 AC-030 AC-031 the results", () => {
  it("F-16 AC-030 posts the note to cancel-by-client, shows the success and refreshes", async () => {
    fetchMock.mockImplementation(() =>
      reply(200, { status: "cancelled_by_client" }),
    );
    renderPage();
    fireEvent.click(clientButton());
    fireEvent.change(noteField(), { target: { value: "Moved away" } });
    submit("Record cancellation");
    await waitFor(() => expect(screen.getByText(d.clientDone)).toBeTruthy());
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/admin/bookings/b1/cancel-by-client");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ note: "Moved away" });
    expect(refresh).toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("F-16 AC-031 posts to cancel-by-studio with no note as an empty object", async () => {
    fetchMock.mockImplementation(() =>
      reply(200, { status: "cancelled_by_studio" }),
    );
    renderPage();
    fireEvent.click(studioButton());
    submit("Refund and cancel");
    await waitFor(() => expect(screen.getByText(d.studioDone)).toBeTruthy());
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/admin/bookings/b1/cancel-by-studio");
    expect(JSON.parse(String(init.body))).toEqual({});
  });

  const inside: [string, number, Record<string, unknown>, string][] = [
    [
      "F-16 AC-032 refund_failed",
      502,
      { error: "refund_failed", stored: false },
      d.refundFailed,
    ],
    [
      "F-16 AC-032 no_deposit_to_refund",
      409,
      { error: "no_deposit_to_refund" },
      d.noDepositToRefund,
    ],
    [
      "F-16 AC-034 transition_not_allowed",
      409,
      { error: "transition_not_allowed" },
      d.notAllowed,
    ],
    ["F-16 AC-034 not_found", 404, { error: "not_found" }, d.notFound],
    [
      "F-16 AC-032 not_configured",
      503,
      { error: "not_configured" },
      d.notConfigured,
    ],
    ["F-16 AC-034 unavailable", 503, { error: "unavailable" }, d.failed],
    ["F-16 AC-034 too_long", 400, { error: "too_long" }, d.tooLong],
  ];
  it.each(inside)(
    "%s stays in the dialog with its message",
    async (_n, status, body, message) => {
      fetchMock.mockImplementation(() => reply(status, body));
      renderPage();
      fireEvent.click(studioButton());
      submit("Refund and cancel");
      await waitFor(() => expect(screen.getByText(message)).toBeTruthy());
      expect(screen.getByRole("dialog")).toBeTruthy();
      expect(refresh).not.toHaveBeenCalled();
    },
  );

  const stored: [string, Record<string, unknown>, string][] = [
    ["email_not_sent", { error: "email_not_sent" }, d.emailNotSent],
    [
      "slot_not_freed with the email sent",
      { error: "slot_not_freed", emailSent: true },
      d.slotNotFreedEmailSent,
    ],
    [
      "slot_not_freed without the email",
      { error: "slot_not_freed", emailSent: false },
      d.slotNotFreedEmailNotSent,
    ],
  ];
  it.each(stored)(
    "F-16 AC-034 %s shows on the page, the booking being cancelled",
    async (_n, body, message) => {
      fetchMock.mockImplementation(() => reply(502, body));
      renderPage();
      fireEvent.click(studioButton());
      submit("Refund and cancel");
      await waitFor(() => expect(screen.getByText(message)).toBeTruthy());
      expect(screen.queryByRole("dialog")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: d.showState }));
      expect(refresh).toHaveBeenCalled();
    },
  );
});

describe("F-16 AC-034 a request in flight", () => {
  it("F-16 AC-031 a double click on Refund and cancel sends one request, and the scrim and Escape keep the dialog until the answer", async () => {
    let answer: (response: Response) => void = () => undefined;
    fetchMock.mockImplementation(
      () => new Promise<Response>((resolve) => (answer = resolve)),
    );
    renderPage();
    fireEvent.click(studioButton());
    const button = screen.getByRole("button", { name: "Refund and cancel" });
    fireEvent.click(button);
    fireEvent.click(button);
    const busy = screen.getByRole("button", { name: d.studioSending });
    expect(busy).toHaveProperty("disabled", true);
    fireEvent.submit(busy.closest("form") as HTMLFormElement);
    fireEvent.click(document.querySelector("[class*=scrim]") as Element);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    answer(
      new Response(JSON.stringify({ status: "cancelled_by_studio" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    await waitFor(() => expect(screen.getByText(d.studioDone)).toBeTruthy());
  });
});

describe("F-16 AC-033 the refund retry", () => {
  it("F-16 AC-033 after a failed refund the notice stays and the button reads Try the refund again…", () => {
    renderPage([
      {
        id: "p1",
        kind: "deposit",
        status: "succeeded",
        amountCents: 2000,
        at,
        reference: "pi_1",
      },
      {
        id: "p2",
        kind: "refund",
        status: "failed",
        amountCents: 2000,
        at: now,
      },
    ] as unknown as BookingDetail["payments"]);
    expect(
      screen.getByText(
        "The booking was not cancelled: Stripe could not refund the deposit.",
      ),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Try the refund again…" }),
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Cancel by the studio…" }),
    ).toBeNull();
  });
});
