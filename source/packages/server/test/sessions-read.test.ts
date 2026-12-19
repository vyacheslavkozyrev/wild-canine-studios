import { afterEach, describe, expect, it, vi } from "vitest";
import type { BookingDocument } from "@wcs/core";
import {
  createMemoryRepositories,
  readSessions,
  type Repositories,
} from "../src/index.js";

const NOW = new Date("2026-12-18T18:00:00.000Z");

const booking = (
  id: string,
  status: string,
  agreedTime: string | undefined,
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
    pets: [{ name: `Pet ${id}`, breed: "x", age: "2" }],
    terms: { name: { en: "Standard", es: "Estándar" } },
    childrenFirstNames: [],
    otherAdults: [],
    preferredTimes: [],
    reschedules: [],
    agreedTime,
    createdAt: NOW.toISOString(),
    updatedAt: NOW.toISOString(),
  }) as unknown as BookingDocument;

async function seeded() {
  const repositories = createMemoryRepositories();
  await repositories.bookings.put(
    booking("b2", "confirmed", "2026-12-20T20:00:00.000Z"),
  );
  await repositories.bookings.put(
    booking("b1", "awaiting_deposit", "2026-12-20T15:00:00.000Z"),
  );
  await repositories.bookings.put(
    booking("b3", "requested", "2026-12-21T15:00:00.000Z"),
  );
  await repositories.bookings.put(
    booking("b4", "confirmed", "2027-01-05T15:00:00.000Z"),
  );
  return repositories;
}

afterEach(() => vi.restoreAllMocks());

describe("readSessions", () => {
  it("F-34 AC-021 refuses a caller who is not the admin", async () => {
    const result = await readSessions({
      repositories: await seeded(),
      isAdmin: false,
      month: "2026-12",
      now: NOW,
    });
    expect(result).toEqual({ ok: false, error: "forbidden" });
  });

  it("F-34 AC-009 returns the month's sessions by day and time, with names only", async () => {
    const result = await readSessions({
      repositories: await seeded(),
      isAdmin: true,
      month: "2026-12",
      now: NOW,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.month).toBe("2026-12");
    expect(result.value.previous).toBe("2026-11");
    expect(result.value.next).toBe("2027-01");
    expect(result.value.days).toHaveLength(1);
    const rows = result.value.days[0]?.sessions ?? [];
    expect(rows.map((r) => r.bookingId)).toEqual(["b1", "b2"]);
    expect(rows[0]).toEqual({
      bookingId: "b1",
      clientName: "Client b1",
      petNames: ["Pet b1"],
      serviceName: "Standard",
      agreedTime: "2026-12-20T15:00:00.000Z",
      status: "awaiting_deposit",
    });
    expect(JSON.stringify(result)).not.toContain("secret.example");
  });

  it("F-34 AC-009 an invalid month is the current month", async () => {
    const result = await readSessions({
      repositories: await seeded(),
      isAdmin: true,
      month: "nonsense",
      now: NOW,
    });
    expect(result.ok && result.value.month).toBe("2026-12");
  });

  it("F-34 AC-022 a failing read returns a code and logs the code only", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const repositories = await seeded();
    const broken: Repositories = {
      ...repositories,
      bookings: {
        ...repositories.bookings,
        list: async () => ({
          ok: false,
          error: { code: "unavailable", documentType: "booking" },
        }),
      },
    };
    const result = await readSessions({
      repositories: broken,
      isAdmin: true,
      month: "2026-12",
      now: NOW,
    });
    expect(result).toEqual({ ok: false, error: "unavailable" });
    expect(error).toHaveBeenCalledWith("sessions", "unavailable");
  });
});
