// @vitest-environment node
import { LAUNCH_SERVICES, type PaymentDocument, type Service } from "@wcs/core";
import {
  createInMemoryReleaseCopyQueue,
  createMemoryRepositories,
  createRequestGuard,
  requestSession,
  seedContent,
  type Repositories,
  type SessionReceipt,
} from "@wcs/server";
import { getServerSession } from "next-auth/next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as approveRoute from "../app/api/admin/bookings/[id]/approve/route";
import * as cancelClientRoute from "../app/api/admin/bookings/[id]/cancel-by-client/route";
import * as cancelStudioRoute from "../app/api/admin/bookings/[id]/cancel-by-studio/route";
import * as declineRoute from "../app/api/admin/bookings/[id]/decline/route";
import * as resendRoute from "../app/api/admin/bookings/[id]/resend-pay-link/route";
import { setContentRepositories } from "../site/content";

// The admin routes of a booking's approval, decline, pay link and
// cancellations (F-16 AC-006, AC-007, AC-010, AC-014, AC-015, AC-034, AC-036):
// over in-memory repositories, a faked session and a fixed clock. No email
// connection and no Stripe key are set, so each follow-up answers its failure.

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
// Every email service the routes build shares one spy on `sendEmail`.
const sendEmail = vi.hoisted(() => vi.fn());
vi.mock("../app/api/book/book-endpoint", async (original) => {
  const actual =
    await original<typeof import("../app/api/book/book-endpoint")>();
  return {
    ...actual,
    emailService: () => {
      const service = actual.emailService();
      return {
        ...service,
        sendEmail: async (...args: Parameters<typeof service.sendEmail>) => {
          sendEmail(...args);
          return service.sendEmail(...args);
        },
      };
    },
  };
});
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  unstable_cache: (read: () => Promise<unknown>) => read,
}));

const origin = "https://wildcaninestudios.com";
const now = new Date("2026-12-10T15:00:00.000Z");
const standard = (LAUNCH_SERVICES as readonly Service[]).find(
  (s) => s.availability !== "holiday",
) as Service;
const agreedTime = "2026-12-20T10:00:00-06:00";
let repositories: Repositories;
let id: string;

const request = {
  serviceId: standard.id,
  client: {
    name: "Ann Lee",
    email: "ann@example.com",
    phone: "+1 847 555 0100",
  },
  location: "Elm Park",
  pets: [{ name: "Rex", breed: "Beagle", age: "3" }],
  preferredChoices: [{ date: "2026-12-20", band: "morning" }],
  language: "en",
  adultConfirmed: true,
  rulesAccepted: true,
  rulesTextVersion: "v0.1",
  release: {
    choice: "pet_only",
    partnerSharing: { share: false },
    releaseTextVersion: "v0.1",
  },
  signature: { fullName: "Ann Lee", consent: true },
  childrenFirstNames: [],
  otherAdults: [],
};

beforeEach(async () => {
  sendEmail.mockClear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
  vi.stubEnv("ADMIN_EMAIL", "owner@example.com");
  vi.stubEnv("AUTH_SECRET", "secret-value-for-tests-only-0123456789");
  vi.stubEnv("AUTH_GOOGLE_ID", "google-client-id-value");
  vi.stubEnv("AUTH_GOOGLE_SECRET", "google-client-secret-value");
  vi.stubEnv("AUTH_URL", origin);
  vi.stubEnv("NEXTAUTH_URL", undefined);
  vi.stubEnv("STRIPE_SECRET_KEY", undefined);
  vi.mocked(getServerSession).mockResolvedValue({
    user: { email: "owner@example.com", name: "Pat" },
    expires: "2027-01-05T00:00:00.000Z",
  });
  repositories = createMemoryRepositories();
  await seedContent(repositories, now.toISOString());
  setContentRepositories(repositories);
  const stored = await requestSession(request, {
    repositories,
    guard: createRequestGuard<SessionReceipt>(() => now),
    queue: createInMemoryReleaseCopyQueue(),
    address: "198.51.100.1",
    now,
  });
  if (!stored.ok) throw new Error("setup");
  const list = await repositories.bookings.list();
  if (!list.ok || list.value[0] === undefined) throw new Error("list");
  id = list.value[0].id;
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

/** Stripe set up: a key and the site URL (no call is made to Stripe). */
const configurePayments = () => {
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_fake_for_tests");
  vi.stubEnv("SITE_URL", origin);
};

const post = (value: unknown): Request =>
  new Request(`${origin}/api/admin/bookings/x/action`, {
    method: "POST",
    headers: { "content-type": "application/json", origin },
    body: JSON.stringify(value),
  });

const forBooking = (bookingId = id) => ({
  params: Promise.resolve({ id: bookingId }),
});

async function stored() {
  const found = await repositories.bookings.get(id);
  if (!found.ok || found.value === null) throw new Error("get");
  return found.value;
}

/** The booking, confirmed, with or without its succeeded deposit. */
async function confirm(withDeposit: boolean) {
  const booking = await stored();
  await repositories.bookings.put({
    ...booking,
    status: "confirmed",
    agreedTime: "2026-12-20T16:00:00.000Z",
    ...(withDeposit && { depositPaymentId: "pay-1" }),
  });
  if (withDeposit) {
    const payment: PaymentDocument = {
      id: "pay-1",
      type: "payment",
      bookingId: id,
      kind: "deposit",
      stripeCheckoutSessionId: "cs_1",
      stripePaymentIntentId: "pi_1",
      stripeEventIds: ["evt_1"],
      amountCents: 2000,
      status: "succeeded",
      at: now.toISOString(),
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
    await repositories.payments.put(payment);
  }
}

describe("F-16 AC-036 the routes admit only the admin", () => {
  it.each([
    ["approve", approveRoute],
    ["decline", declineRoute],
    ["resend-pay-link", resendRoute],
    ["cancel-by-client", cancelClientRoute],
    ["cancel-by-studio", cancelStudioRoute],
  ])(
    "F-16 AC-036 %s answers 401 without a session and changes nothing",
    async (_name, route) => {
      vi.mocked(getServerSession).mockResolvedValue(null);
      const before = await stored();
      const response = await route.POST(post({ agreedTime }), forBooking());
      expect(response.status).toBe(401);
      expect(await stored()).toEqual(before);
    },
  );

  it("F-16 AC-036 answers 401 to the other methods too", async () => {
    vi.mocked(getServerSession).mockResolvedValue(null);
    expect((await approveRoute.GET(post({}), forBooking())).status).toBe(401);
  });

  it("F-16 AC-036 answers 405 to another method for the admin", async () => {
    const response = await approveRoute.GET(post({}), forBooking());
    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("POST");
  });
});

describe("F-16 AC-039 without Stripe the routes change nothing", () => {
  it("F-16 AC-039 approve answers 503 not_configured, the booking stays requested and no email is sent", async () => {
    const before = await stored();
    const response = await approveRoute.POST(
      post({ agreedTime }),
      forBooking(),
    );
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "not_configured" });
    expect(await stored()).toEqual(before);
    expect(before.status).toBe("requested");
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("F-16 AC-039 resend-pay-link answers 503 not_configured and keeps the token and sends no email", async () => {
    configurePayments();
    await approveRoute.POST(post({ agreedTime }), forBooking());
    vi.stubEnv("STRIPE_SECRET_KEY", undefined);
    const before = await stored();
    sendEmail.mockClear();
    const response = await resendRoute.POST(post({}), forBooking());
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "not_configured" });
    expect(await stored()).toEqual(before);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("F-16 AC-039 a Stripe key without the site URL counts as not set up", async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_fake_for_tests");
    vi.stubEnv("SITE_URL", "");
    const response = await approveRoute.POST(
      post({ agreedTime }),
      forBooking(),
    );
    expect(response.status).toBe(503);
    expect((await stored()).status).toBe("requested");
  });
});

describe("approve", () => {
  beforeEach(configurePayments);

  it("F-16 AC-006 stores the approval and says the email was not sent", async () => {
    const response = await approveRoute.POST(
      post({ agreedTime }),
      forBooking(),
    );
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({
      error: "email_not_sent",
      stored: true,
      emailSent: false,
    });
    const booking = await stored();
    expect(booking.status).toBe("awaiting_deposit");
    expect(booking.payTokenHash).toBeDefined();
  });

  it("F-16 AC-007 refuses a time that is not ISO text, a missing time and a wrong state", async () => {
    const shape = await approveRoute.POST(
      post({ agreedTime: 5 }),
      forBooking(),
    );
    expect(shape.status).toBe(400);
    expect(await shape.json()).toEqual({
      error: "invalid_input",
      path: ["agreedTime"],
    });
    const missing = await approveRoute.POST(post({}), forBooking());
    expect(missing.status).toBe(400);
    expect(((await missing.json()) as { path: unknown }).path).toEqual([
      "agreedTime",
    ]);
    expect((await stored()).status).toBe("requested");
    await approveRoute.POST(post({ agreedTime }), forBooking());
    const again = await approveRoute.POST(post({ agreedTime }), forBooking());
    expect(again.status).toBe(409);
    expect(((await again.json()) as { error: string }).error).toBe(
      "transition_not_allowed",
    );
  });

  it("F-16 AC-006 answers 404 for an unknown booking and 400 for a body that is not an object", async () => {
    expect(
      (await approveRoute.POST(post({ agreedTime }), forBooking("nope")))
        .status,
    ).toBe(404);
    expect((await approveRoute.POST(post([1]), forBooking())).status).toBe(400);
  });
});

describe("resend-pay-link", () => {
  beforeEach(configurePayments);

  it("F-16 AC-014 replaces the token and says the email was not sent", async () => {
    await approveRoute.POST(post({ agreedTime }), forBooking());
    const first = (await stored()).payTokenHash;
    const response = await resendRoute.POST(post({}), forBooking());
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({
      error: "email_not_sent",
      stored: true,
      emailSent: false,
    });
    expect((await stored()).payTokenHash).not.toBe(first);
  });

  it("F-16 AC-014 refuses a booking that is not awaiting its deposit", async () => {
    const response = await resendRoute.POST(post({}), forBooking());
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: "transition_not_allowed",
      path: ["status"],
    });
  });
});

describe("decline", () => {
  it("F-16 AC-015 stores the decline and says the email was not sent", async () => {
    const response = await declineRoute.POST(
      post({ note: "No room" }),
      forBooking(),
    );
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({
      error: "email_not_sent",
      stored: true,
      emailSent: false,
    });
    expect((await stored()).status).toBe("declined");
  });

  it("F-16 AC-015 answers 502 slot_not_freed when the held slot cannot be freed, and never the note", async () => {
    const booking = await stored();
    await repositories.bookings.put({
      ...booking,
      holidaySlot: { holidayDateId: "hd-1", startTime: "10:00" },
    });
    vi.spyOn(repositories.holidayDates, "get").mockResolvedValue({
      ok: false,
      error: { code: "unavailable" },
    } as never);
    const response = await declineRoute.POST(
      post({ note: "private note" }),
      forBooking(),
    );
    expect(response.status).toBe(502);
    const text = await response.text();
    expect(JSON.parse(text)).toEqual({
      error: "slot_not_freed",
      stored: true,
      emailSent: false,
    });
    expect(text).not.toContain("private note");
    expect((await stored()).status).toBe("declined");
  });

  it("F-16 AC-015 refuses a note that is not text, a note too long and a second decline", async () => {
    const shape = await declineRoute.POST(post({ note: 5 }), forBooking());
    expect(shape.status).toBe(400);
    expect(await shape.json()).toEqual({
      error: "invalid_input",
      path: ["note"],
    });
    const long = await declineRoute.POST(
      post({ note: "x".repeat(1001) }),
      forBooking(),
    );
    expect(long.status).toBe(400);
    expect((await stored()).status).toBe("requested");
    await declineRoute.POST(post({}), forBooking());
    const again = await declineRoute.POST(post({}), forBooking());
    expect(again.status).toBe(409);
  });
});

describe("cancel-by-client", () => {
  it("F-16 AC-030 cancels a confirmed booking and says the email was not sent", async () => {
    await confirm(true);
    const response = await cancelClientRoute.POST(
      post({ note: "Called" }),
      forBooking(),
    );
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({
      error: "email_not_sent",
      stored: true,
      emailSent: false,
    });
    expect((await stored()).status).not.toBe("confirmed");
  });

  it("F-16 AC-030 refuses a booking that is not confirmed", async () => {
    const response = await cancelClientRoute.POST(post({}), forBooking());
    expect(response.status).toBe(409);
    expect((await stored()).status).toBe("requested");
  });
});

describe("cancel-by-studio", () => {
  it("F-16 AC-034 answers 503 not_configured without a Stripe key and changes nothing", async () => {
    await confirm(true);
    const response = await cancelStudioRoute.POST(post({}), forBooking());
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "not_configured" });
    expect((await stored()).status).toBe("confirmed");
  });

  it("F-16 AC-034 answers 409 no_deposit_to_refund when the deposit is missing", async () => {
    await confirm(false);
    const response = await cancelStudioRoute.POST(post({}), forBooking());
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: "no_deposit_to_refund",
      stored: false,
    });
  });

  it("F-16 AC-034 refuses a note that is not text", async () => {
    await confirm(true);
    const response = await cancelStudioRoute.POST(
      post({ note: [] }),
      forBooking(),
    );
    expect(response.status).toBe(400);
  });
});

describe("what the routes log and answer", () => {
  it("F-16 AC-036 logs nothing and answers no personal data or token", async () => {
    configurePayments();
    const spies = (["log", "info", "warn", "error", "debug"] as const).map(
      (name) => vi.spyOn(console, name).mockImplementation(() => undefined),
    );
    const answers = [
      await approveRoute.POST(post({ agreedTime }), forBooking()),
      await resendRoute.POST(post({}), forBooking()),
      await declineRoute.POST(post({ note: "private note" }), forBooking()),
      await cancelClientRoute.POST(post({}), forBooking()),
      await cancelStudioRoute.POST(post({}), forBooking()),
    ];
    for (const answer of answers) {
      const text = await answer.text();
      expect(text).not.toMatch(/ann@example|Ann Lee|Rex|private note|pay\//);
    }
    for (const spy of spies) {
      const logged = JSON.stringify(spy.mock.calls);
      expect(logged).not.toMatch(/ann@example|Ann Lee|Rex|private note|pay\//);
    }
  });
});
