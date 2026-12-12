import { cleanup, screen } from "@testing-library/react";
import {
  createFakePaymentGateway,
  type FakePaymentGateway,
  type Repositories,
} from "@wcs/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PayPage, {
  dynamic,
  generateMetadata,
} from "../app/[locale]/pay/[token]/page";
import CancelledPage from "../app/[locale]/pay/[token]/cancelled/page";
import DonePage, {
  generateMetadata as doneMetadata,
} from "../app/[locale]/pay/[token]/done/page";
import { messageAt, messagesFor, renderInLocale } from "./intl-helpers";
import { payNow, payToken, setupAwaitingDeposit } from "./pay-fixtures";

// The client's pay routes (F-16 AC-012, AC-019, AC-039): over in-memory
// repositories, the fake gateway and a fixed clock.

const gateway = vi.hoisted(() => ({
  current: undefined as FakePaymentGateway | undefined,
}));

vi.mock("@wcs/server", async (original) => ({
  ...(await original<typeof import("@wcs/server")>()),
  paymentGatewayFromEnv: () => gateway.current,
}));
vi.mock("next/navigation", () => ({
  permanentRedirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  unstable_cache: (read: () => Promise<unknown>) => read,
}));
vi.mock(
  "next-intl/server",
  async () => (await import("./intl-helpers")).intlServer,
);

let repositories: Repositories;
let bookingId: string;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(payNow);
  gateway.current = createFakePaymentGateway();
  ({ repositories, bookingId } = await setupAwaitingDeposit());
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const params = (locale: string, token = payToken) => ({
  params: Promise.resolve({ locale, token }),
});
const states = (locale: string, key: string) =>
  String(messageAt(locale, `Pay.states.${key}`));

async function show(locale: string, token = payToken) {
  renderInLocale(locale, await PayPage(params(locale, token)));
}

describe("F-16 the pay page", () => {
  it("F-16 AC-012 an open page creates a Checkout Session and redirects to it", async () => {
    await expect(PayPage(params("en"))).rejects.toThrow(
      "REDIRECT:https://checkout.fake.test/cs_fake_1",
    );
    expect(gateway.current?.checkouts).toHaveLength(1);
    expect(gateway.current?.checkouts[0]).toMatchObject({
      bookingId,
      amountCents: 2000,
      returnPath: `/pay/${payToken}`,
    });
  });

  it("F-16 AC-012 a Spanish booking returns to the Spanish path", async () => {
    ({ bookingId } = await setupAwaitingDeposit("es"));
    await expect(PayPage(params("es"))).rejects.toThrow("REDIRECT:");
    expect(gateway.current?.checkouts[0]?.returnPath).toBe(
      `/es/pay/${payToken}`,
    );
  });

  it("F-16 AC-013 a past deadline shows the expired page with the first name and the service only", async () => {
    await setupAwaitingDeposit("en", "2026-12-10T14:00:00.000Z");
    await show("en");
    expect(
      screen.getByRole("heading", { name: states("en", "expired.title") }),
    ).toBeTruthy();
    expect(document.body.textContent).not.toContain("Ann");
    expect(document.body.textContent).not.toMatch(/2026|deadline/);
    expect(document.body.textContent).not.toContain("Lee");
    expect(document.body.textContent).not.toContain("ann@example.com");
    expect(gateway.current?.checkouts).toHaveLength(0);
  });

  it("F-16 AC-013 a paid deposit shows the paid page and creates nothing", async () => {
    const booking = await repositories.bookings.get(bookingId);
    if (!booking.ok || booking.value === null) throw new Error("get");
    await repositories.bookings.put({ ...booking.value, status: "confirmed" });
    await show("en");
    expect(
      screen.getByRole("heading", { name: states("en", "paid.title") }),
    ).toBeTruthy();
    expect(gateway.current?.checkouts).toHaveLength(0);
  });

  it.each(["short", "unknown-token-0123456789abcdefghijklmnopqrs"])(
    "F-16 AC-013 an unknown or malformed link (%s) shows the not-found page",
    async (token) => {
      await show("en", token);
      expect(
        screen.getByRole("heading", { name: states("en", "not_found.title") }),
      ).toBeTruthy();
      expect(gateway.current?.checkouts).toHaveLength(0);
    },
  );

  it("F-16 AC-039 an open page without Stripe shows the not-set-up page", async () => {
    gateway.current = {
      ...createFakePaymentGateway(),
      configured: false,
      createDepositCheckout: async () => ({
        ok: false,
        error: "not_configured",
      }),
    };
    await show("es");
    expect(
      screen.getByRole("heading", {
        name: states("es", "not_configured.title"),
      }),
    ).toBeTruthy();
  });

  it("F-16 AC-039 a Checkout failure shows the try-again page", async () => {
    gateway.current?.failWith("unreachable");
    await show("en");
    expect(
      screen.getByRole("heading", {
        name: states("en", "unavailable.title"),
      }),
    ).toBeTruthy();
  });

  it("F-16 AC-039 is never indexed, forwarded or cached", async () => {
    const meta = await generateMetadata(params("en"));
    expect(meta.robots).toEqual({ index: false, follow: false });
    expect(meta.referrer).toBe("no-referrer");
    expect((await doneMetadata(params("en"))).robots).toEqual({
      index: false,
      follow: false,
    });
    expect(dynamic).toBe("force-dynamic");
  });
});

describe("F-16 the return pages", () => {
  it("F-16 AC-019 done and cancelled change no state and create no session", async () => {
    const before = await repositories.bookings.get(bookingId);
    renderInLocale("en", await DonePage(params("en")));
    expect(
      screen.getByRole("heading", { name: states("en", "done.title") }),
    ).toBeTruthy();
    cleanup();
    renderInLocale("es", await CancelledPage(params("es")));
    expect(
      screen.getByRole("heading", { name: states("es", "cancelled.title") }),
    ).toBeTruthy();
    expect(await repositories.bookings.get(bookingId)).toEqual(before);
    const payments = await repositories.payments.listByBooking(bookingId);
    expect(payments.ok && payments.value).toEqual([]);
    expect(gateway.current?.checkouts).toHaveLength(0);
  });

  it("F-16 AC-039 en.json and es.json have the same Pay keys", () => {
    const keys = (value: unknown, prefix = ""): string[] =>
      typeof value === "object" && value !== null
        ? Object.entries(value).flatMap(([k, v]) => keys(v, `${prefix}${k}.`))
        : [prefix];
    expect(keys((messagesFor("es") as Record<string, unknown>)["Pay"])).toEqual(
      keys((messagesFor("en") as Record<string, unknown>)["Pay"]),
    );
  });
});
