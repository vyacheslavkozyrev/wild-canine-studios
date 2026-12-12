import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { BookingDetail, SignerView } from "@wcs/server";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RequestPage } from "../components/admin/bookings/request-page";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";

// The actions of the admin request page (F-15 screens 15 and 16): resend a
// link or a copy, record a change received in writing.

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), refresh }),
}));

const texts = adminMessages.Admin.Bookings;
const fetchMock = vi.fn<typeof fetch>();
const at = "2026-12-10T22:12:00.000Z";
const none = { share: false } as const;

const signed = (
  id: string,
  name: string,
  role: SignerView["role"],
  adultIndex: number | undefined,
  copySent: boolean,
): SignerView => ({
  role,
  ...(adultIndex !== undefined && { adultIndex }),
  name,
  email: `${name.toLowerCase().replace(" ", ".")}@example.com`,
  signed: true,
  release: {
    id,
    signedAt: at,
    signedChoice: "portfolio_only",
    signedPartnerSharing: none,
    choice: "portfolio_only",
    partnerSharing: none,
    releaseTextVersion: "v0.1",
    rulesTextVersion: "v0.1",
    copySent,
    ...(copySent && { copySentAt: at }),
    changes: [],
  },
});

const detail = (): BookingDetail => ({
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
    preferredChoices: [],
    overdue: false,
    terms: {
      serviceId: "s1",
      name: { en: "Standard", es: "Estándar" },
      sessionMinutes: 60,
      photoCount: 15,
      priceCents: 30000,
      depositCents: 2000,
      extraPhotoCents: 1500,
      referralDiscountPercent: 0,
      deliveryDays: 14,
    },
  },
  payments: [],
  actions: [],
  signers: [
    signed("rel-maya", "Maya Miller", "client", undefined, true),
    signed("rel-dana", "Dana Miller", "other_adult", 0, false),
    {
      role: "other_adult",
      adultIndex: 1,
      name: "Sam Miller",
      email: "sam@example.com",
      signed: false,
      linkSentAt: at,
    },
  ],
  releaseSummary: "2 of 3 signed",
  copyLinks: {},
  depositWaitHours: 48,
});

const reply = (status: number, body: unknown) =>
  Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );

function renderPage() {
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      <RequestPage detail={detail()} />
    </NextIntlClientProvider>,
  );
}

const card = (name: string) =>
  screen.getByRole("heading", { name }).closest("li") as HTMLElement;

beforeEach(() => {
  refresh.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("F-15 AC-033 resend link and resend copy", () => {
  it("F-15 AC-033 shows when the link of a missing adult was sent", () => {
    renderPage();
    expect(card("Sam Miller").textContent).toContain(
      "Link sent Dec 10, 4:12 PM",
    );
  });

  it("F-15 AC-033 Resend link posts the adult's index, says the old link is dead and refreshes", async () => {
    fetchMock.mockImplementation(() => reply(200, null));
    renderPage();
    fireEvent.click(
      within(card("Sam Miller")).getByRole("button", {
        name: "Resend the signing link to Sam Miller",
      }),
    );
    await screen.findByText(
      "A new link was sent to sam@example.com. The old link no longer works.",
    );
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/admin/bookings/b1/resend-link");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({ adultIndex: 1 });
    expect(refresh).toHaveBeenCalledOnce();
  });

  it.each([
    [409, "link_closed", texts.actions.errors.link_closed],
    [502, "send_failed", texts.actions.errors.send_failed],
    [503, "unavailable", texts.actions.errors.unavailable],
    [404, "not_found", texts.actions.errors.not_found],
  ])(
    "F-15 AC-033 Resend link answered %i %s shows its message and does not refresh",
    async (status, code, message) => {
      fetchMock.mockImplementation(() => reply(status, { error: code }));
      renderPage();
      fireEvent.click(
        within(card("Sam Miller")).getByRole("button", {
          name: /Resend the signing link/,
        }),
      );
      expect((await screen.findByRole("alert")).textContent).toContain(message);
      expect(refresh).not.toHaveBeenCalled();
    },
  );

  it("F-15 AC-033 a network failure is the unavailable message", async () => {
    fetchMock.mockImplementation(() => Promise.reject(new Error("offline")));
    renderPage();
    fireEvent.click(
      within(card("Sam Miller")).getByRole("button", {
        name: /Resend the signing link/,
      }),
    );
    expect((await screen.findByRole("alert")).textContent).toContain(
      texts.actions.errors.unavailable,
    );
  });

  it("F-15 AC-033 a signed adult has no Resend link, only a missing one", () => {
    renderPage();
    for (const name of ["Maya Miller", "Dana Miller"]) {
      expect(
        within(card(name)).queryByRole("button", {
          name: /Resend the signing link/,
        }),
      ).toBeNull();
    }
    expect(
      within(card("Sam Miller")).getByRole("button", {
        name: /Resend the signing link/,
      }),
    ).toBeTruthy();
  });

  it("F-15 AC-033 Resend copy posts the release id and says it is queued", async () => {
    fetchMock.mockImplementation(() => reply(200, null));
    renderPage();
    fireEvent.click(
      within(card("Dana Miller")).getByRole("button", {
        name: "Resend the signed copy to Dana Miller",
      }),
    );
    await screen.findByText(texts.actions.copyQueued);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/admin/bookings/b1/resend-copy");
    expect(JSON.parse(init.body as string)).toEqual({ releaseId: "rel-dana" });
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("F-15 AC-033 Resend copy is disabled with its reason once the copy was sent, and a queue failure is shown", async () => {
    fetchMock.mockImplementation(() => reply(503, { error: "unavailable" }));
    renderPage();
    const sent = within(card("Maya Miller")).getByRole("button", {
      name: /Resend the signed copy/,
    }) as HTMLButtonElement;
    expect(sent.disabled).toBe(true);
    expect(card("Maya Miller").textContent).toContain(
      texts.actions.copySentDisabled,
    );
    fireEvent.click(
      within(card("Dana Miller")).getByRole("button", {
        name: /Resend the signed copy/,
      }),
    );
    expect((await screen.findByRole("alert")).textContent).toContain(
      texts.actions.errors.unavailable,
    );
  });
});

describe("F-15 AC-035 AC-037 record a change", () => {
  const open = () =>
    fireEvent.click(screen.getByRole("button", { name: texts.change.open }));
  const choose = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(new RegExp(`^${label}`)), {
      target: { value },
    });
  const submit = () =>
    fireEvent.click(screen.getByRole("button", { name: texts.change.record }));

  it("F-15 AC-035 opens the form with the signed signers only, and Cancel closes it", () => {
    renderPage();
    open();
    const signer = screen.getByLabelText(texts.change.signer);
    expect(
      [...signer.querySelectorAll("option")].map((o) => o.textContent),
    ).toEqual(["Maya Miller", "Dana Miller"]);
    expect(screen.getByText(texts.change.notSaved)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: texts.change.cancel }));
    expect(screen.queryByRole("form")).toBeNull();
    expect(
      screen.getByRole("button", { name: texts.change.open }),
    ).toBeDefined();
  });

  it("F-15 AC-035 posts the signer, choice, partner and date, closes and refreshes the history", async () => {
    fetchMock.mockImplementation(() => reply(200, { choice: "private" }));
    renderPage();
    open();
    choose("Signer", "rel-dana");
    choose("New choice", "full_promotion");
    choose("Date received", "2026-12-12");
    fireEvent.click(screen.getByLabelText(texts.change.share));
    choose("Partner or shelter name", "Happy Tails");
    submit();
    await screen.findByText(texts.change.recorded);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/admin/bookings/b1/release-change");
    expect(JSON.parse(init.body as string)).toEqual({
      releaseId: "rel-dana",
      choice: "full_promotion",
      partnerSharing: { share: true, partnerName: "Happy Tails" },
      receivedOn: "2026-12-12",
    });
    expect(refresh).toHaveBeenCalledOnce();
    expect(screen.queryByRole("form")).toBeNull();
  });

  it("F-15 AC-037 shows each refusal beside its field, keeps the typed values and focuses the first", async () => {
    fetchMock.mockImplementation(() =>
      reply(400, { error: "invalid_date", path: ["receivedOn"] }),
    );
    renderPage();
    open();
    choose("New choice", "private");
    choose("Date received", "2027-12-20");
    submit();
    const date = await screen.findByLabelText(/^Date received/);
    await waitFor(() => expect(document.activeElement).toBe(date));
    expect(date.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText(texts.change.errors.invalid_date).id).toBe(
      date.getAttribute("aria-describedby"),
    );
    expect((date as HTMLInputElement).value).toBe("2027-12-20");
    expect(
      (screen.getByLabelText(/^New choice/) as HTMLSelectElement).value,
    ).toBe("private");
    expect(screen.getByRole("alert").textContent).toContain(
      texts.change.refused,
    );
    expect(refresh).not.toHaveBeenCalled();
  });

  it.each([
    ["release_choice_required", "New choice"],
    ["partner_name_required", "Partner or shelter name"],
    ["required", "Date received"],
  ])("F-15 AC-037 %s is shown by its field", async (code, label) => {
    fetchMock.mockImplementation(() => reply(400, { error: code }));
    renderPage();
    open();
    fireEvent.click(screen.getByLabelText(texts.change.share));
    submit();
    const field = await screen.findByLabelText(new RegExp(`^${label}`));
    expect(field.getAttribute("aria-invalid")).toBe("true");
  });

  it("F-15 AC-037 sends no choice when none was made, so core refuses it", async () => {
    fetchMock.mockImplementation(() => reply(200, {}));
    renderPage();
    open();
    submit();
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).not.toHaveProperty("choice");
  });

  it("F-15 AC-035 an unavailable answer is the form's own message and keeps the form open", async () => {
    fetchMock.mockImplementation(() => reply(503, { error: "unavailable" }));
    renderPage();
    open();
    choose("New choice", "private");
    submit();
    expect((await screen.findByRole("alert")).textContent).toContain(
      texts.change.failed,
    );
    expect(screen.getByRole("form")).toBeDefined();
  });
});
