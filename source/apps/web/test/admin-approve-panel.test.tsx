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

// The approve panel (F-16 screens 03, 04, 05 and 12).

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), refresh }),
}));

const texts = adminMessages.Admin.Bookings.approve;
const fetchMock = vi.fn<typeof fetch>();
const at = "2026-12-10T22:12:00.000Z";
const now = "2026-12-11T22:30:00.000Z";

function detail(extra: Partial<BookingDetail["booking"]> = {}): BookingDetail {
  return {
    booking: {
      id: "b1",
      createdAt: at,
      status: "requested",
      language: "en",
      serviceName: "Standard",
      client: { name: "Maya Miller", email: "maya@example.com", phone: "1" },
      pets: [{ name: "Biscuit", breed: "Lab", age: "3" }],
      childrenFirstNames: [],
      location: "Park",
      preferredChoices: [
        { date: "2027-01-10", band: "morning" },
        { date: "2027-01-11", band: "golden_hour" },
      ],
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
      ...extra,
    },
    payments: [],
    actions: [
      { action: "approve", enabled: true },
      { action: "decline", enabled: true },
    ],
    signers: [],
    releaseSummary: "1 of 1 signed",
    copyLinks: {},
    depositWaitHours: 48,
  };
}

function renderPanel(
  booking: Partial<BookingDetail["booking"]> = {},
  paymentsConfigured = true,
) {
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      <RequestPage
        detail={detail(booking)}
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

const submit = () =>
  fireEvent.click(screen.getByRole("button", { name: texts.submit }));
const dateField = () => screen.getByLabelText(/^Date/) as HTMLInputElement;
const timeField = () =>
  screen.getByLabelText(/^Time \(Chicago\)/) as HTMLInputElement;

beforeEach(() => {
  refresh.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("F-16 AC-007 the approve panel for a Standard or Gotcha Day booking", () => {
  it("F-16 AC-007 prefills the date and time from the first choice and notes the deadline", () => {
    renderPanel();
    expect(dateField().value).toBe("2027-01-10");
    expect(timeField().value).toBe("09:00");
    expect(
      screen.getByText(
        "Prefilled from the first choice (morning, from 9:00 AM). Change it freely.",
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(
        "Deadline for the deposit: Sun, Dec 13, 2026, 4:30 PM (48 hours from now).",
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(
        "The client gets an email with a link to pay the $20.00 deposit. The link works for 48 hours.",
      ),
    ).toBeTruthy();
  });

  it("F-16 AC-007 prefills a golden hour choice at 5:00 PM", () => {
    renderPanel({
      preferredChoices: [{ date: "2027-02-01", band: "golden_hour" }],
    });
    expect(timeField().value).toBe("17:00");
  });

  it("F-16 AC-007 posts the edited Chicago time as an instant, in winter and in summer time", async () => {
    fetchMock.mockImplementation(() =>
      reply(200, { status: "awaiting_deposit" }),
    );
    renderPanel();
    fireEvent.change(dateField(), { target: { value: "2027-07-10" } });
    fireEvent.change(timeField(), { target: { value: "10:30" } });
    submit();
    await screen.findByText(texts.approved);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/admin/bookings/b1/approve");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({
      agreedTime: "2027-07-10T15:30:00.000Z",
    });
  });

  it("F-16 AC-007 sends the prefilled time unchanged (winter, UTC-6)", async () => {
    fetchMock.mockImplementation(() =>
      reply(200, { status: "awaiting_deposit" }),
    );
    renderPanel();
    submit();
    await screen.findByText(texts.approved);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({
      agreedTime: "2027-01-10T15:00:00.000Z",
    });
  });
});

describe("F-16 AC-010 a refused approval", () => {
  it("F-16 AC-010 shows a past time beside the fields, the banner, and focuses the first", async () => {
    fetchMock.mockImplementation(() =>
      reply(400, { error: "time_in_past", path: ["agreedTime"] }),
    );
    renderPanel();
    fireEvent.change(dateField(), { target: { value: "2026-12-07" } });
    fireEvent.change(timeField(), { target: { value: "02:30" } });
    submit();
    await screen.findByText(texts.refused);
    expect(screen.getByText(texts.errors.pastDate)).toBeTruthy();
    expect(screen.getByText(texts.errors.time_in_past)).toBeTruthy();
    expect(dateField().getAttribute("aria-invalid")).toBe("true");
    expect(timeField().getAttribute("aria-invalid")).toBe("true");
    await waitFor(() => expect(document.activeElement).toBe(dateField()));
    expect(screen.queryByText(texts.approved)).toBeNull();
    expect(refresh).not.toHaveBeenCalled();
    expect(dateField().value).toBe("2026-12-07");
  });

  it("F-16 AC-010 a time later today that is already past is refused on the time field only", async () => {
    fetchMock.mockImplementation(() =>
      reply(400, { error: "time_in_past", path: ["agreedTime"] }),
    );
    renderPanel();
    fireEvent.change(dateField(), { target: { value: "2026-12-11" } });
    submit();
    await screen.findByText(texts.errors.time_in_past);
    expect(screen.queryByText(texts.errors.pastDate)).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(timeField()));
  });

  it("F-16 AC-010 an empty date is refused as required on the date field", async () => {
    fetchMock.mockImplementation(() =>
      reply(400, { error: "required", path: ["agreedTime"] }),
    );
    renderPanel();
    fireEvent.change(dateField(), { target: { value: "" } });
    submit();
    await screen.findByText(texts.errors.required);
    expect(
      JSON.parse((fetchMock.mock.calls[0]?.[1] as RequestInit).body as string),
    ).toEqual({});
    expect(dateField().getAttribute("aria-invalid")).toBe("true");
    expect(timeField().getAttribute("aria-invalid")).toBeNull();
  });

  it("F-16 AC-010 a request that is no longer open shows the banner with its reason", async () => {
    fetchMock.mockImplementation(() =>
      reply(409, { error: "transition_not_allowed" }),
    );
    renderPanel();
    submit();
    const alert = await screen.findByText(
      new RegExp(texts.errors.transition_not_allowed),
    );
    expect(alert.textContent).toContain(texts.refusedGeneral);
  });
});

describe("F-16 AC-009 and AC-011 the result of an approval", () => {
  it("F-16 AC-009 says the link was sent to the client, without the address, and refreshes", async () => {
    fetchMock.mockImplementation(() =>
      reply(200, { status: "awaiting_deposit" }),
    );
    renderPanel();
    submit();
    const status = await screen.findByText(
      "Approved. The deposit link was sent to the client.",
    );
    expect(status.textContent).not.toContain("maya@example.com");
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("F-16 AC-011 an email that was not sent says the request is approved and to use Resend pay link", async () => {
    fetchMock.mockImplementation(() =>
      reply(502, { error: "email_not_sent", stored: true, emailSent: false }),
    );
    renderPanel();
    submit();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(
      "The request is approved. The email was not sent: use Resend pay link.",
    );
    expect(screen.queryByRole("button", { name: texts.submit })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: texts.showState }));
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("F-16 AC-009 an unavailable store says it was not approved and keeps the form", async () => {
    fetchMock.mockImplementation(() => reply(503, { error: "unavailable" }));
    renderPanel();
    submit();
    expect((await screen.findByRole("alert")).textContent).toContain(
      texts.failed,
    );
    expect(screen.getByRole("button", { name: texts.submit })).toBeTruthy();
  });
});

describe("F-16 AC-008 a holiday booking", () => {
  it("F-16 AC-008 shows the held slot with its time, no time field, and posts no time", async () => {
    fetchMock.mockImplementation(() =>
      reply(200, { status: "awaiting_deposit" }),
    );
    renderPanel({
      preferredChoices: [],
      holidaySlot: { kind: "holiday", date: "2026-12-20", startTime: "10:00" },
    });
    expect(screen.queryByLabelText(/^Time/)).toBeNull();
    expect(screen.queryByLabelText(/^Date/)).toBeNull();
    const agreed = screen.getByText(/the held slot; it cannot be changed here/);
    expect(agreed.parentElement?.textContent).toContain(
      "Agreed time Sun, Dec 20, 2026 · 10:00 AM (the held slot; it cannot be changed here)",
    );
    expect(screen.getByText(texts.holdNote)).toBeTruthy();
    expect(
      screen.getByText("Deadline for the deposit: Sun, Dec 13, 2026, 4:30 PM."),
    ).toBeTruthy();
    submit();
    await screen.findByText(texts.approved);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({});
  });
});

describe("F-16 AC-039 payments not set up", () => {
  it("F-16 AC-039 shows the banner and a disabled button with its reason when the server has no Stripe settings", () => {
    renderPanel({}, false);
    expect(screen.getByRole("alert").textContent).toContain(
      "Payments are not set up (no Stripe key), so Approve is off.",
    );
    const button = screen.getByRole("button", { name: texts.submit });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(button.getAttribute("aria-describedby")).toBe("approve-off-reason");
    expect(screen.getByText(texts.disabledReason)).toBeTruthy();
    expect(screen.queryByLabelText(/^Date/)).toBeNull();
    fireEvent.click(button);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("F-16 AC-039 an answer of not_configured switches the panel to the same state and changes nothing", async () => {
    fetchMock.mockImplementation(() => reply(503, { error: "not_configured" }));
    renderPanel();
    submit();
    await screen.findByText(texts.notConfiguredTitle);
    expect(
      (screen.getByRole("button", { name: texts.submit }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    expect(refresh).not.toHaveBeenCalled();
  });
});
