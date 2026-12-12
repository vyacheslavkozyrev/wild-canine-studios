import { LAUNCH_SERVICES, type BookingDocument, type Service } from "@wcs/core";
import { cleanup, render, screen, within } from "@testing-library/react";
import { getServerSession } from "next-auth/next";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RequestDetailPage from "../app/admin/(frame)/bookings/[id]/page";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";
import { contentRepositories } from "../site/content";
import { setHolidayContent, setLaunchContent } from "./content-helpers";

// The request page's state, terms, payments and actions (F-16 screens 02, 07, 08, 11).

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  redirect: vi.fn((to: string) => {
    throw new Error(`redirect ${to}`);
  }),
  notFound: vi.fn(() => {
    throw new Error("not found");
  }),
}));

const [, , standard] = LAUNCH_SERVICES as [Service, Service, Service];
const at = "2026-12-10T22:12:00.000Z";

beforeEach(() => {
  vi.stubEnv("ADMIN_EMAIL", "owner@example.com");
  vi.stubEnv("AUTH_SECRET", "secret-value-for-tests-only-0123456789");
  vi.stubEnv("AUTH_GOOGLE_ID", "google-client-id-value");
  vi.stubEnv("AUTH_GOOGLE_SECRET", "google-client-secret-value");
  vi.stubEnv("AUTH_URL", "https://wildcaninestudios.com");
  vi.stubEnv("NEXTAUTH_URL", undefined);
  vi.stubEnv("AGREEMENTS_DIR", undefined);
  vi.stubEnv("AGREEMENTS_BLOB_ENDPOINT", undefined);
  vi.mocked(getServerSession).mockResolvedValue({
    user: { email: "owner@example.com", name: "Google Name" },
    expires: "2027-01-01",
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const booking = (
  status: BookingDocument["status"],
  extra: Partial<BookingDocument> = {},
): BookingDocument =>
  ({
    id: "b1",
    type: "booking",
    client: {
      name: "Priya Shah",
      email: "priya@example.com",
      phone: "847 555 0142",
    },
    pets: [{ name: "Biscuit", breed: "Labrador", age: "3 years" }],
    childrenFirstNames: [],
    otherAdults: [],
    location: "Deerfield Park, Buffalo Grove",
    preferredTimes: [],
    preferredChoices: [{ date: "2027-01-17", band: "afternoon" }],
    serviceId: standard.id,
    terms: {
      serviceId: standard.id,
      name: standard.name,
      sessionMinutes: 60,
      photoCount: 10,
      priceCents: 25000,
      depositCents: 2000,
      extraPhotoCents: 1500,
      referralDiscountPercent: 10,
      deliveryDays: 14,
    },
    language: "en",
    status,
    reschedules: [],
    fingerprint: "fp-b1",
    createdAt: "2026-12-09T01:05:00.000Z",
    updatedAt: at,
    ...extra,
  }) as BookingDocument;

async function seed(
  status: BookingDocument["status"],
  options: {
    signed?: boolean;
    extra?: Partial<BookingDocument>;
    payments?: {
      id: string;
      kind: "deposit" | "refund";
      status: string;
      at: string;
      ref: string;
    }[];
  } = {},
) {
  const repositories = await setLaunchContent();
  await repositories.bookings.put(booking(status, options.extra));
  if (options.signed ?? true) {
    await repositories.releases.put({
      id: "rel-1",
      type: "release",
      bookingId: "b1",
      signer: {
        name: "Priya Shah",
        email: "priya@example.com",
        role: "client",
      },
      choice: "portfolio_only",
      partnerSharing: { share: false },
      rulesAccepted: true,
      signedAt: at,
      textVersion: "v0.1",
      rulesTextVersion: "v0.1",
      signedCopyBlob: "rel-1.pdf",
      changes: [],
      updatedAt: at,
    });
  }
  for (const p of options.payments ?? []) {
    await repositories.payments.put({
      id: p.id,
      type: "payment",
      bookingId: "b1",
      kind: p.kind,
      amountCents: 2000,
      status: p.status,
      stripeEventIds: [],
      ...(p.kind === "deposit"
        ? { stripePaymentIntentId: p.ref }
        : { stripeRefundId: p.ref }),
      at: p.at,
      createdAt: at,
      updatedAt: at,
    } as never);
  }
}

async function open(id = "b1") {
  const page = RequestDetailPage({ params: Promise.resolve({ id }) });
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      {(await page) as ReactNode}
    </NextIntlClientProvider>,
  );
}

const slots = () =>
  [...document.querySelectorAll("[data-action]")].map((el) =>
    el.getAttribute("data-action"),
  );

describe("F-16 AC-003 AC-005 the request page", () => {
  it("F-16 AC-003 shows the status, received date, terms with the referral, and no payments yet", async () => {
    await seed("requested");
    await open();
    expect(screen.getByText("Requested")).toBeDefined();
    expect(screen.getByText(/^received Dec 8, 7:05 PM$/)).toBeDefined();
    expect(
      screen.getByText(`${standard.name.en} · $250.00 · deposit $20.00`),
    ).toBeDefined();
    expect(screen.getByText("No payments yet.")).toBeDefined();
  });

  it("F-16 AC-003 shows the terms with the referral code and rate", async () => {
    await seed("requested", {
      extra: { referral: { referrerId: "r1", discountPercent: 10 } },
    });
    await open();
    expect(screen.getByText(/deposit \$20\.00 · referral 10%$/)).toBeDefined();
  });

  it("F-16 AC-003 AC-005 shows the agreed time and the deposit due, with the resend and decline slots", async () => {
    await seed("awaiting_deposit", {
      extra: {
        agreedTime: "2027-01-17T19:00:00.000Z",
        depositDeadline: "2026-12-12T23:30:00.000Z",
      },
    });
    await open();
    expect(screen.getByText("agreed Sun, Jan 17, 1:00 PM")).toBeDefined();
    expect(screen.getByText("Sun, Jan 17, 2027 · 1:00 PM")).toBeDefined();
    expect(
      screen.getByText(/^\$20\.00 due by Sat, Dec 12, 2026 · 5:30 PM\./),
    ).toBeDefined();
    expect(slots()).toEqual(["resendPayLink", "decline"]);
  });

  it("F-16 AC-003 shows the held holiday slot and no preferred times", async () => {
    await setHolidayContent([
      { id: "h1", date: "2026-12-19", published: true },
    ]);
    await contentRepositories().bookings.put(
      booking("requested", {
        preferredChoices: [],
        holidaySlot: { holidayDateId: "h1", startTime: "10:20" },
      } as Partial<BookingDocument>),
    );
    await open();
    expect(screen.getByText("Sat, Dec 19, 2026 · 10:20 AM slot")).toBeDefined();
    expect(screen.queryByText("Preferred times")).toBeNull();
  });
});

describe("F-16 AC-004 AC-006 the actions each state shows", () => {
  it("F-16 AC-004 AC-006 requested without the client's release: Approve is disabled with its reason, Decline stays", async () => {
    await seed("requested", { signed: false });
    await open();
    const approve = screen.getByRole("button", { name: "Approve" });
    expect(approve).toHaveProperty("disabled", true);
    expect(approve.getAttribute("aria-describedby")).toBe("approve-reason");
    expect(
      screen.getByText(
        "Approve needs the client's signed release. Priya has not signed yet.",
      ),
    ).toBeDefined();
    expect(slots()).toEqual(["decline"]);
  });

  it("F-16 AC-004 requested with the release: no disabled button, approve and decline slots", async () => {
    await seed("requested");
    await open();
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
    expect(slots()).toEqual(["approve", "decline"]);
  });

  it("F-16 AC-004 confirmed: the two cancellation slots and the deposit payment with a short reference", async () => {
    await seed("confirmed", {
      extra: { agreedTime: "2027-01-03T17:00:00.000Z" },
      payments: [
        {
          id: "p1",
          kind: "deposit",
          status: "succeeded",
          at: "2026-12-11T21:02:00.000Z",
          ref: "pi_3QxAbCdEfGhIjKl4f2a",
        },
      ],
    });
    await open();
    expect(slots()).toEqual(["cancelByClient", "cancelByStudio"]);
    expect(
      screen.getByText("Client: deposit kept · Studio: refunded"),
    ).toBeDefined();
    const row = within(screen.getByRole("table")).getAllByRole(
      "row",
    )[1] as HTMLElement;
    const cells = within(row)
      .getAllByRole("cell")
      .map((c) => c.textContent);
    expect(cells).toEqual([
      "Deposit",
      "$20.00",
      "Paid",
      "Dec 11, 3:02 PM",
      "pi_…4f2a",
    ]);
    expect(document.body.textContent).not.toContain("pi_3QxAbCdEf");
  });

  it("F-16 AC-004 states with no action show no action area", async () => {
    for (const status of [
      "declined",
      "cancelled_by_client",
      "expired",
    ] as const) {
      await seed(status);
      await open();
      expect(slots()).toEqual([]);
      expect(screen.queryByRole("region", { name: "Actions" })).toBeNull();
      cleanup();
    }
  });

  it("F-16 AC-005 a failed refund shows the notice on the confirmed booking and the retry hint, with the payments", async () => {
    await seed("confirmed", {
      payments: [
        {
          id: "p1",
          kind: "deposit",
          status: "succeeded",
          at: "2026-12-11T21:02:00.000Z",
          ref: "pi_3QxAbCdEfGhIjKl4f2a",
        },
        {
          id: "p2",
          kind: "refund",
          status: "failed",
          at: "2026-12-13T15:15:00.000Z",
          ref: "re_3QxAbCdEfGhIjKl91cc",
        },
      ],
    });
    await open();
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain(
      "The booking was not cancelled: Stripe could not refund the deposit.",
    );
    expect(screen.getByText("Try the refund again…")).toBeDefined();
    expect(screen.getByText("re_…91cc")).toBeDefined();
    expect(screen.getByText("Failed")).toBeDefined();
  });

  it("F-16 AC-005 no refund notice without a failed refund", async () => {
    await seed("confirmed");
    await open();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("F-16 AC-003 access", () => {
  it("F-16 AC-003 an unknown id answers not found", async () => {
    await seed("requested");
    await expect(open("nope")).rejects.toThrow("not found");
  });

  it("F-16 AC-003 a visitor with no admin session is sent to sign in", async () => {
    vi.mocked(getServerSession).mockResolvedValue(null);
    await expect(open()).rejects.toThrow(/^redirect /);
  });
});
