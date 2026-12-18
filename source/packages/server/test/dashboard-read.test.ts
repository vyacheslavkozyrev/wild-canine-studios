import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  BookingDocument,
  PaymentDocument,
  ReviewDocument,
} from "@wcs/core";
import {
  createMemoryRepositories,
  readDashboard,
  type Repositories,
} from "../src/index.js";

const NOW = new Date("2026-12-18T18:00:00.000Z");
const iso = (days: number) =>
  new Date(NOW.getTime() + days * 86_400_000).toISOString();

const booking = (
  id: string,
  status: string,
  extra: Record<string, unknown> = {},
): BookingDocument =>
  ({
    id,
    type: "booking",
    status,
    language: "en",
    client: {
      name: `Client ${id}`,
      email: `${id}@secret.example`,
      phone: "5551",
    },
    pets: [],
    terms: { name: { en: "Standard", es: "Estándar" } },
    childrenFirstNames: [],
    otherAdults: [],
    preferredTimes: [],
    reschedules: [],
    createdAt: iso(-5),
    updatedAt: iso(-5),
    ...extra,
  }) as unknown as BookingDocument;

const review = (bookingId: string, status: string): ReviewDocument =>
  ({
    id: `review-${bookingId}`,
    type: "review",
    bookingId,
    status,
    version: 1,
  }) as unknown as ReviewDocument;

const payment = (id: string, amountCents: number): PaymentDocument =>
  ({
    id,
    type: "payment",
    bookingId: "b1",
    kind: "deposit",
    amountCents,
    status: "succeeded",
    at: iso(-1),
    stripeEventIds: [],
    createdAt: iso(-1),
    updatedAt: iso(-1),
  }) as unknown as PaymentDocument;

async function seeded() {
  const repositories = createMemoryRepositories();
  await repositories.bookings.put(booking("b1", "requested"));
  await repositories.bookings.put(
    booking("b2", "confirmed", {
      agreedTime: iso(3),
      deliveryDueDate: "2026-12-10",
    }),
  );
  await repositories.payments.put(payment("p1", 2000));
  await repositories.reviews.put(review("b1", "submitted"), null);
  await repositories.reviews.put(review("b2", "published"), null);
  await repositories.reviews.put(review("b3", "removed"), null);
  await repositories.reviews.put(review("b4", "invited"), null);
  return repositories;
}

/** Wraps every repository so each call is recorded by name. */
function recording(repositories: Repositories) {
  const calls: string[] = [];
  const wrapped = Object.fromEntries(
    Object.entries(repositories).map(([name, repository]) => [
      name,
      new Proxy(repository as object, {
        get(target, key) {
          const member = Reflect.get(target, key) as unknown;
          if (typeof member !== "function") return member;
          return (...args: unknown[]) => {
            calls.push(`${name}.${String(key)}`);
            return (member as (...a: unknown[]) => unknown).apply(target, args);
          };
        },
      }),
    ]),
  ) as unknown as Repositories;
  return { wrapped, calls };
}

afterEach(() => vi.restoreAllMocks());

describe("readDashboard", () => {
  it("F-23 AC-031 refuses a caller that is not the admin and reads nothing", async () => {
    const { wrapped, calls } = recording(await seeded());
    const result = await readDashboard({
      repositories: wrapped,
      isAdmin: false,
      now: NOW,
    });
    expect(result).toEqual({ ok: false, error: { code: "forbidden" } });
    expect(calls).toEqual([]);
  });

  it("F-23 AC-032 calls no repository write method", async () => {
    const { wrapped, calls } = recording(await seeded());
    await readDashboard({ repositories: wrapped, isAdmin: true, now: NOW });
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.filter((call) => !/\.(get|list)\w*$/.test(call))).toEqual([]);
  });

  it("F-23 AC-033 reads each repository once, however many bookings there are", async () => {
    const repositories = await seeded();
    for (let i = 0; i < 25; i += 1) {
      await repositories.bookings.put(booking(`n${i}`, "confirmed"));
    }
    const { wrapped, calls } = recording(repositories);
    await readDashboard({ repositories: wrapped, isAdmin: true, now: NOW });
    expect(new Set(calls).size).toBe(calls.length);
    expect(calls).toEqual(
      expect.arrayContaining([
        "bookings.list",
        "releases.list",
        "payments.list",
        "orders.list",
        "galleries.list",
        "referrers.list",
        "referralShares.list",
        "payouts.list",
        "reviews.list",
      ]),
    );
  });

  it("F-23 AC-004 AC-005 AC-006 rows carry the service, pets and missing signatures", async () => {
    const repositories = await seeded();
    await repositories.bookings.put(
      booking("b5", "confirmed", {
        agreedTime: iso(2),
        pets: [{ name: "Biscuit", breed: "Lab", age: "3" }],
        childrenFirstNames: ["Ana"],
      }),
    );
    const result = await readDashboard({
      repositories,
      isAdmin: true,
      now: NOW,
    });
    if (!result.ok) throw new Error("expected a dashboard");
    const requests = result.value.requests;
    expect(requests.ok && requests.value.rows[0]?.serviceName).toBe("Standard");
    const upcoming = result.value.upcoming;
    const row =
      upcoming.ok && upcoming.value.rows.find((r) => r.bookingId === "b5");
    expect(row && row.petNames).toEqual(["Biscuit"]);
    expect(row && row.signaturesMissing).toBeGreaterThan(0);
    expect(JSON.stringify(row)).not.toMatch(/secret\.example|5551/);
  });

  it("F-23 AC-024 AC-025 counts only the submitted reviews as waiting", async () => {
    const result = await readDashboard({
      repositories: await seeded(),
      isAdmin: true,
      now: NOW,
    });
    expect(result.ok && result.value.reviewsWaiting).toEqual({
      ok: true,
      value: 1,
    });
  });

  it("F-23 AC-038 uses the clock it is given for the time boundaries", async () => {
    const repositories = await seeded();
    const at = (now: Date) =>
      readDashboard({ repositories, isAdmin: true, now });
    const soon = await at(NOW);
    const later = await at(new Date(NOW.getTime() + 30 * 86_400_000));
    const total = (r: typeof soon) =>
      r.ok && r.value.upcoming.ok ? r.value.upcoming.value.total : -1;
    expect(total(soon)).toBe(1);
    expect(total(later)).toBe(0);
  });

  it("F-23 AC-034 a failing read fails only its panels, with a code, and logs the code", async () => {
    const repositories = await seeded();
    vi.spyOn(repositories.payments, "list").mockRejectedValue(
      new Error("boom for Client b1"),
    );
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await readDashboard({
      repositories,
      isAdmin: true,
      now: NOW,
    });
    if (!result.ok) throw new Error("expected a dashboard");
    expect(result.value.payments).toEqual({ ok: false, error: "unavailable" });
    expect(result.value.requests.ok).toBe(true);
    expect(result.value.reviewsWaiting.ok).toBe(true);
    expect(error).toHaveBeenCalledWith("dashboard", "payments", "unavailable");
  });

  it("F-23 AC-035 holds no email, phone or hash in the result or the log", async () => {
    const repositories = await seeded();
    vi.spyOn(repositories.orders, "list").mockRejectedValue(new Error("x"));
    const calls: unknown[][] = [];
    for (const method of ["error", "info", "warn", "log"] as const) {
      vi.spyOn(console, method).mockImplementation((...args) => {
        calls.push(args);
      });
    }
    const result = await readDashboard({
      repositories,
      isAdmin: true,
      now: NOW,
    });
    const text = JSON.stringify([result, calls]);
    expect(text).not.toContain("secret.example");
    expect(text).not.toContain("5551");
    expect(JSON.stringify(calls)).not.toContain("Client");
    expect(text).toContain("Client b2");
  });
});
