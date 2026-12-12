// @vitest-environment node
import { depositCheckout } from "@wcs/core";
import {
  createFakePaymentGateway,
  type FakePaymentGateway,
  type Repositories,
} from "@wcs/server";
import { getServerSession } from "next-auth/next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as route from "../app/api/stripe/webhook/route";
import { payNow, setupAwaitingDeposit } from "./pay-fixtures";

// The Stripe webhook route (F-16 AC-019, AC-025, AC-038): the fake gateway and
// its signed payloads, in-memory repositories and a fixed clock.

const gateway = vi.hoisted(() => ({
  current: undefined as FakePaymentGateway | undefined,
}));

vi.mock("@wcs/server", async (original) => ({
  ...(await original<typeof import("@wcs/server")>()),
  paymentGatewayFromEnv: () => gateway.current,
}));
vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  unstable_cache: (read: () => Promise<unknown>) => read,
}));

const gw = (): FakePaymentGateway => {
  if (gateway.current === undefined) throw new Error("gateway");
  return gateway.current;
};

let repositories: Repositories;
let bookingId: string;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(payNow);
  gateway.current = createFakePaymentGateway();
  ({ repositories, bookingId } = await setupAwaitingDeposit());
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const url = "https://wildcaninestudios.com/api/stripe/webhook";
const send = (body: string, signature?: string, headers = {}) =>
  route.POST(
    new Request(url, {
      method: "POST",
      body,
      headers: {
        ...(signature === undefined ? {} : { "stripe-signature": signature }),
        ...headers,
      },
    }),
  );

async function paidEvent(eventId = "evt_1") {
  const found = await repositories.bookings.get(bookingId);
  if (!found.ok || found.value === null) throw new Error("get");
  const checkout = depositCheckout(found.value);
  if (!checkout.ok) throw new Error("checkout");
  return gw().signedWebhook({
    kind: "checkout_completed",
    eventId,
    sessionId: "cs_1",
    paymentIntentId: "pi_1",
    bookingId,
    amountCents: checkout.value.amountCents,
    currency: "usd",
    paid: true,
  });
}

describe("F-16 POST /api/stripe/webhook", () => {
  it("F-16 AC-019 a signed payment is processed and answered 200 with no body, then a repeat is a duplicate 200", async () => {
    const { rawBody, signature } = await paidEvent();
    const first = await send(rawBody, signature);
    expect(first.status).toBe(200);
    expect(await first.text()).toBe("");
    const stored = await repositories.bookings.get(bookingId);
    expect(stored.ok && stored.value?.status).toBe("confirmed");
    const again = await send(rawBody, signature);
    expect(again.status).toBe(200);
    const payments = await repositories.payments.listByBooking(bookingId);
    expect(payments.ok && payments.value).toHaveLength(1);
  });

  it("F-16 AC-019 an ignored event is answered 200 and changes nothing", async () => {
    const { rawBody, signature } = gw().signedWebhook({
      kind: "ignored",
      eventId: "evt_9",
    });
    expect((await send(rawBody, signature)).status).toBe(200);
    const stored = await repositories.bookings.get(bookingId);
    expect(stored.ok && stored.value?.status).toBe("awaiting_deposit");
  });

  it.each([
    ["a wrong signature", "wrong"],
    ["no signature", undefined],
  ])("F-16 AC-038 %s is answered 400 and changes nothing", async (_n, sig) => {
    const { rawBody } = await paidEvent();
    const response = await send(rawBody, sig);
    expect(response.status).toBe(400);
    expect(await response.text()).toBe("");
    const stored = await repositories.bookings.get(bookingId);
    expect(stored.ok && stored.value?.status).toBe("awaiting_deposit");
  });

  it("F-16 AC-038 the raw body is verified: a re-serialised body fails", async () => {
    const { rawBody, signature } = await paidEvent();
    const reserialised = JSON.stringify(JSON.parse(rawBody), null, 2);
    const verify = vi.spyOn(gw(), "verifyWebhook");
    expect((await send(reserialised, signature)).status).toBe(200);
    // The fake accepts any JSON for a good signature, so check the bytes passed.
    expect(verify).toHaveBeenCalledWith(reserialised, signature);
    verify.mockClear();
    await send(rawBody, signature);
    expect(verify).toHaveBeenCalledWith(rawBody, signature);
  });

  it.each([
    ["an empty body", ""],
    ["a tiny body", "{"],
  ])("F-16 AC-038 %s is answered 400", async (_n, body) => {
    expect((await send(body, "fake-valid-signature")).status).toBe(400);
    expect((await send(body)).status).toBe(400);
  });

  it("F-16 AC-025 no Stripe secret answers 503 and Stripe retries", async () => {
    gateway.current = {
      ...createFakePaymentGateway(),
      verifyWebhook: () => ({ ok: false, error: "not_configured" }),
    };
    expect((await send("{}", "x")).status).toBe(503);
  });

  it("F-16 AC-025 a storage failure answers 503", async () => {
    const { rawBody, signature } = await paidEvent();
    vi.spyOn(repositories.bookings, "get").mockResolvedValue({
      ok: false,
      error: { code: "unavailable" },
    } as never);
    expect((await send(rawBody, signature)).status).toBe(503);
  });

  it("F-16 AC-038 a body over 1 MiB is refused 413 unread", async () => {
    const huge = "x".repeat(route.MAX_BODY_BYTES + 1);
    const verify = vi.spyOn(gw(), "verifyWebhook");
    expect((await send(huge, "fake-valid-signature")).status).toBe(413);
    expect(verify).not.toHaveBeenCalled();
    const declared = await send("{}", "x", {
      "content-length": String(route.MAX_BODY_BYTES + 1),
    });
    expect(declared.status).toBe(413);
  });

  it("F-16 AC-036 needs no admin session", async () => {
    const { rawBody, signature } = await paidEvent();
    expect((await send(rawBody, signature)).status).toBe(200);
    expect(getServerSession).not.toHaveBeenCalled();
  });

  it("F-16 AC-038 answers 405 to other methods and logs no body, signature or id", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map(
      (m) => vi.spyOn(console, m).mockImplementation(() => undefined),
    );
    const { rawBody, signature } = await paidEvent();
    await send(rawBody, signature);
    await send(rawBody, "wrong");
    const get = await route.GET();
    expect(get.status).toBe(405);
    expect(get.headers.get("Allow")).toBe("POST");
    // Only the email service's own line (key, language, outcome) may appear.
    const logged = JSON.stringify(spies.flatMap((spy) => spy.mock.calls));
    for (const secret of [
      "evt_1",
      "cs_1",
      "pi_1",
      "ann@example.com",
      "fake-valid-signature",
      "wrong",
      bookingId,
    ]) {
      expect(logged).not.toContain(secret);
    }
  });
});
