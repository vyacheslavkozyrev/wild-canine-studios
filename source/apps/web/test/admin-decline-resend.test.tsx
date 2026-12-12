import {
  cleanup,
  within,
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

// The decline panel and the resend of the pay link (F-16 screens 06 and 07).

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), refresh }),
}));

const d = adminMessages.Admin.Bookings.decline;
const r = adminMessages.Admin.Bookings.resend;
const fetchMock = vi.fn<typeof fetch>();
const at = "2026-12-10T22:12:00.000Z";
const now = "2026-12-11T22:30:00.000Z";

function detail(
  status: "requested" | "awaiting_deposit",
  actions: BookingDetail["actions"],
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
      ...(status === "awaiting_deposit" && {
        depositDeadline: "2026-12-13T22:30:00.000Z",
      }),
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
    payments: [],
    actions,
    signers: [],
    releaseSummary: "1 of 1 signed",
    copyLinks: {},
    depositWaitHours: 48,
  };
}

function renderPage(booking: BookingDetail, paymentsConfigured = true) {
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      <RequestPage
        detail={booking}
        now={now}
        paymentsConfigured={paymentsConfigured}
      />
    </NextIntlClientProvider>,
  );
}

const requested = () =>
  renderPage(
    detail("requested", [
      { action: "approve", enabled: true },
      { action: "decline", enabled: true },
    ]),
  );
const awaiting = (paymentsConfigured = true) =>
  renderPage(
    detail("awaiting_deposit", [
      { action: "resendPayLink", enabled: true },
      { action: "decline", enabled: true },
    ]),
    paymentsConfigured,
  );

const reply = (status: number, body: unknown) =>
  Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );

const openDecline = () =>
  fireEvent.click(screen.getByRole("button", { name: "Decline…" }));
const confirm = () =>
  fireEvent.click(screen.getByRole("button", { name: d.submit }));
const noteField = () =>
  screen.getByLabelText(/Message to the client/) as HTMLTextAreaElement;
const resend = () => screen.getByRole("button", { name: r.submit });

beforeEach(() => {
  refresh.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("F-16 AC-015 the decline panel", () => {
  it("F-16 AC-015 opens the panel with its explanation, a counter and a 1000 character limit", () => {
    requested();
    expect(screen.queryByText(d.title)).toBeNull();
    openDecline();
    expect(screen.getByText(d.title)).toBeTruthy();
    expect(screen.getByText(d.lead)).toBeTruthy();
    expect(noteField().maxLength).toBe(1000);
    expect(screen.getByText("0 / 1000")).toBeTruthy();
    fireEvent.change(noteField(), { target: { value: "Sorry, booked." } });
    expect(screen.getByText("14 / 1000")).toBeTruthy();
    expect(document.activeElement).toBe(noteField());
  });

  it("F-16 AC-015 posts the message and shows the success, then refreshes", async () => {
    fetchMock.mockImplementation(() => reply(200, { status: "declined" }));
    requested();
    openDecline();
    fireEvent.change(noteField(), { target: { value: "Sorry" } });
    confirm();
    await screen.findByText(d.declined);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/admin/bookings/b1/decline");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({ note: "Sorry" });
    expect(refresh).toHaveBeenCalled();
  });

  it("F-16 AC-015 posts no note when the message is empty", async () => {
    fetchMock.mockImplementation(() => reply(200, { status: "declined" }));
    requested();
    openDecline();
    confirm();
    await screen.findByText(d.declined);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({});
  });

  it("F-16 AC-015 Cancel closes the panel, drops the text and returns focus to Decline", async () => {
    requested();
    openDecline();
    fireEvent.change(noteField(), { target: { value: "draft" } });
    fireEvent.click(
      within(screen.getByRole("form", { name: d.title })).getByRole("button", {
        name: d.cancel,
      }),
    );
    expect(screen.queryByText(d.title)).toBeNull();
    const button = screen.getByRole("button", { name: "Decline…" });
    await waitFor(() => expect(document.activeElement).toBe(button));
    expect(fetchMock).not.toHaveBeenCalled();
    openDecline();
    expect(noteField().value).toBe("");
  });

  it("F-16 AC-015 shows too_long beside the field, focuses it and keeps the text", async () => {
    fetchMock.mockImplementation(() =>
      reply(400, { error: "too_long", path: ["note"] }),
    );
    requested();
    openDecline();
    fireEvent.change(noteField(), { target: { value: "abc" } });
    confirm();
    await screen.findByText(d.tooLong);
    expect(noteField().getAttribute("aria-invalid")).toBe("true");
    await waitFor(() => expect(document.activeElement).toBe(noteField()));
    expect(noteField().value).toBe("abc");
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("F-16 AC-016 AC-018 a decline whose later step failed", () => {
  it("F-16 AC-018 says the request is declined and the email was not sent", async () => {
    fetchMock.mockImplementation(() =>
      reply(502, { error: "email_not_sent", stored: true, emailSent: false }),
    );
    requested();
    openDecline();
    confirm();
    await screen.findByText(d.emailNotSent);
    expect(screen.queryByText(d.declined)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: d.showState }));
    expect(refresh).toHaveBeenCalled();
  });

  it("F-16 AC-016 says the held slot still needs freeing and that the email went out", async () => {
    fetchMock.mockImplementation(() =>
      reply(502, { error: "slot_not_freed", stored: true, emailSent: true }),
    );
    requested();
    openDecline();
    confirm();
    await screen.findByText(d.slotNotFreedEmailSent);
    expect(d.slotNotFreedEmailSent).toContain("The hourly job will try again");
  });

  it("F-16 AC-016 says the held slot still needs freeing and that the email did not go out", async () => {
    fetchMock.mockImplementation(() =>
      reply(502, { error: "slot_not_freed", stored: true, emailSent: false }),
    );
    requested();
    openDecline();
    confirm();
    await screen.findByText(d.slotNotFreedEmailNotSent);
  });
});

describe("F-16 AC-017 a decline refused by the state", () => {
  it("F-16 AC-017 shows that the request can no longer be declined and keeps the panel", async () => {
    fetchMock.mockImplementation(() =>
      reply(409, { error: "transition_not_allowed" }),
    );
    requested();
    openDecline();
    confirm();
    await screen.findByText(d.notAllowed);
    expect(screen.getByText(d.title)).toBeTruthy();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("F-16 AC-017 says the request no longer exists on a 404", async () => {
    fetchMock.mockImplementation(() => reply(404, { error: "not_found" }));
    requested();
    openDecline();
    confirm();
    await screen.findByText(d.notFound);
  });

  it("F-16 AC-017 shows a general failure on a network error", async () => {
    fetchMock.mockImplementation(() => Promise.reject(new Error("down")));
    requested();
    openDecline();
    confirm();
    await screen.findByText(d.failed);
  });
});

describe("F-16 AC-014 resend pay link", () => {
  it("F-16 AC-014 shows the button with its hint on an awaiting-deposit booking", () => {
    awaiting();
    expect(resend().hasAttribute("disabled")).toBe(false);
    expect(screen.getByText(r.hint)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Decline…" })).toBeTruthy();
  });

  it("F-16 AC-014 posts to the route and shows the success", async () => {
    fetchMock.mockImplementation(() =>
      reply(200, { status: "awaiting_deposit" }),
    );
    awaiting();
    fireEvent.click(resend());
    await screen.findByText(r.sent);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/admin/bookings/b1/resend-pay-link");
    expect(init.method).toBe("POST");
    expect(refresh).toHaveBeenCalled();
  });

  it("F-16 AC-014 disables the button with its reason when payments are not set up", () => {
    awaiting(false);
    expect(resend().hasAttribute("disabled")).toBe(true);
    expect(screen.getByText(r.disabledReason)).toBeTruthy();
    fireEvent.click(resend());
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("F-16 AC-014 shows that the email was not sent", async () => {
    fetchMock.mockImplementation(() =>
      reply(502, { error: "email_not_sent", stored: true, emailSent: false }),
    );
    awaiting();
    fireEvent.click(resend());
    await screen.findByText(r.emailNotSent);
  });

  it("F-16 AC-014 shows the passed deadline", async () => {
    fetchMock.mockImplementation(() =>
      reply(409, {
        error: "transition_not_allowed",
        path: ["depositDeadline"],
      }),
    );
    awaiting();
    fireEvent.click(resend());
    await screen.findByText(
      "The deadline has passed; the request will be declined at the next hourly run.",
    );
  });

  it("F-16 AC-014 shows another state as no longer waiting for the deposit", async () => {
    fetchMock.mockImplementation(() =>
      reply(409, { error: "transition_not_allowed" }),
    );
    awaiting();
    fireEvent.click(resend());
    await screen.findByText(r.notAllowed);
  });

  it("F-16 AC-014 turns the button off when the server says payments are not configured", async () => {
    fetchMock.mockImplementation(() => reply(503, { error: "not_configured" }));
    awaiting();
    fireEvent.click(resend());
    await screen.findByText(r.notConfigured);
    expect(resend().hasAttribute("disabled")).toBe(true);
  });
});
