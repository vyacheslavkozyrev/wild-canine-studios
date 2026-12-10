import { describe, expect, it } from "vitest";
import { createCosmosHolidayDateRepository } from "../src/repositories/cosmos/documents";
import type { CosmosDatabase } from "../src/repositories/cosmos/sdk";

const old = {
  id: "h1",
  type: "holidayDate",
  date: "2026-12-12",
  deliveryDate: "2026-12-19",
  published: true,
  startTime: "10:00",
  endTime: "11:00",
  slotMinutes: 30,
  slots: [
    { startTime: "10:00", status: "booked" },
    { startTime: "10:30", status: "free" },
  ],
  updatedAt: "2026-12-07T15:00:00.000Z",
};
const converted = {
  id: "h1",
  type: "holidayDate",
  version: 0,
  date: "2026-12-12",
  deliveryDate: "2026-12-19",
  published: true,
  slots: [
    { startTime: "10:00", endTime: "10:30", status: "booked" },
    { startTime: "10:30", endTime: "11:00", status: "free" },
  ],
  updatedAt: "2026-12-07T15:00:00.000Z",
};

// A fake database holding one stored document, with Cosmos DB's system properties.
const databaseWith = (document: object): CosmosDatabase => ({
  container: () => ({
    item: () => ({
      read: async () => ({ resource: { ...document, _etag: "e", _ts: 1 } }),
      delete: async () => ({}),
      replace: async () => ({}),
    }),
    items: {
      query: () => ({
        fetchAll: async () => ({
          resources: [{ ...document, _etag: "e", _ts: 1 }],
        }),
      }),
      upsert: async () => ({}),
      create: async () => ({}),
      batch: async () => ({ code: 200, result: [] }),
    },
  }),
});

describe("F-12 AC-001 a holiday date saved in the old shape", () => {
  it("lists and reads as the new shape", async () => {
    const repository = createCosmosHolidayDateRepository(databaseWith(old));
    expect(await repository.list()).toEqual({ ok: true, value: [converted] });
    expect(await repository.get("h1")).toEqual({ ok: true, value: converted });
  });

  it("F-12 AC-002 is refused when broken", async () => {
    const repository = createCosmosHolidayDateRepository(
      databaseWith({ ...old, endTime: "10:15" }),
    );
    expect(await repository.list()).toEqual({
      ok: false,
      error: { code: "invalid_document", documentType: "holidayDate" },
    });
  });
});
