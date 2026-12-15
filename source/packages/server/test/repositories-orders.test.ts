import { describe, expect, it } from "vitest";
import {
  createMemoryOrderRepository,
  createMemoryRepositories,
} from "../src/index";
import { createCosmosOrderRepository as orders } from "../src/repositories/cosmos/orders";
import type { CosmosDatabase } from "../src/repositories/cosmos/sdk";
import { orderContract } from "./contracts/order-repositories";
import * as samples from "./contracts/samples";

// A fake of the SDK's database for the order documents: etags that move with
// every write, queries answered by their parameters, and a failure on demand.
function fakeDatabase(failWith?: unknown) {
  const calls: { container: string; operation: string }[] = [];
  const stored = new Map<string, object>();
  const writes = new Map<string, number>();
  const etagOf = (key: string) => `e${writes.get(key) ?? 0}`;
  const write = (key: string, body: object) => {
    stored.set(key, structuredClone(body));
    writes.set(key, (writes.get(key) ?? 0) + 1);
  };
  const fail = () => {
    if (failWith !== undefined) throw failWith;
  };
  const database: CosmosDatabase = {
    container: (container) => ({
      item: (id) => ({
        read: async () => {
          calls.push({ container, operation: "read" });
          fail();
          const document = stored.get(`${container}/${id}`);
          return {
            resource: document && {
              ...document,
              _etag: etagOf(`${container}/${id}`),
              _ts: 1,
            },
          };
        },
        delete: async () => {
          calls.push({ container, operation: "delete" });
          fail();
          stored.delete(`${container}/${id}`);
        },
        replace: async (body, etag) => {
          calls.push({ container, operation: "replace" });
          fail();
          if (etag !== etagOf(`${container}/${id}`)) {
            throw Object.assign(new Error("moved"), { code: 412 });
          }
          write(`${container}/${id}`, body);
        },
      }),
      items: {
        query: (query) => ({
          fetchAll: async () => {
            calls.push({ container, operation: "query" });
            fail();
            const resources = [...stored]
              .filter(
                ([key, doc]) =>
                  key.startsWith(`${container}/`) &&
                  query.parameters.every(({ name, value }) => {
                    if (name === "@sessionId") {
                      const order = doc as {
                        checkoutSessionId?: string;
                        voided?: { sessionId: string };
                      };
                      return (
                        order.checkoutSessionId === value ||
                        order.voided?.sessionId === value
                      );
                    }
                    return (
                      (doc as Record<string, unknown>)[name.slice(1)] === value
                    );
                  }),
              )
              .map(([key, doc]) => ({ ...doc, _etag: etagOf(key), _ts: 1 }));
            return { resources };
          },
        }),
        upsert: async (body) => {
          calls.push({ container, operation: "upsert" });
          fail();
          write(`${container}/${(body as { id: string }).id}`, body);
          return {};
        },
        create: async (body) => {
          calls.push({ container, operation: "create" });
          fail();
          const { id } = body as { id: string };
          if (stored.has(`${container}/${id}`)) {
            throw Object.assign(new Error("exists"), { code: 409 });
          }
          write(`${container}/${id}`, body);
          return {};
        },
        batch: async () => ({ code: 200, result: [] }),
      },
    }),
  };
  return { database, calls };
}

const sample = () => {
  const order = samples.orders[0];
  if (order === undefined) throw new Error("none");
  return order;
};

describe("F-19 order repositories", () => {
  orderContract(createMemoryOrderRepository);
  orderContract(() => orders(fakeDatabase().database));

  it("F-19 AC-004 the set of repositories holds the order repository", () => {
    expect(typeof createMemoryRepositories().orders.getBySession).toBe(
      "function",
    );
  });

  it("F-19 AC-004 reads and writes orders only in the bookings container", async () => {
    const { database, calls } = fakeDatabase();
    const repository = orders(database);
    await repository.put(sample(), null);
    await repository.getByBooking(sample().bookingId);
    await repository.getBySession("cs_a");
    expect(new Set(calls.map(({ container }) => container))).toEqual(
      new Set(["bookings"]),
    );
  });

  it("F-19 AC-044 refuses a replace on a stale etag as conflict", async () => {
    const { database } = fakeDatabase();
    await orders(database).put(sample(), null);
    const container = database.container("bookings");
    const old = {
      container: () => ({
        ...container,
        item: (...args: Parameters<typeof container.item>) => ({
          ...container.item(...args),
          read: async () => ({
            resource: { ...sample(), _etag: "old", _ts: 1 },
          }),
        }),
      }),
    } as unknown as CosmosDatabase;
    expect(await orders(old).put({ ...sample(), version: 2 }, 1)).toEqual({
      ok: false,
      error: { code: "conflict", documentType: "order" },
    });
  });

  it("F-19 AC-004 reports a failed read or write as unavailable without its detail", async () => {
    const { database } = fakeDatabase(new Error("secret detail"));
    const repository = orders(database);
    const unavailable = {
      ok: false,
      error: { code: "unavailable", documentType: "order" },
    };
    expect(await repository.put(sample(), null)).toEqual(unavailable);
    expect(await repository.getByBooking("booking-a")).toEqual(unavailable);
  });

  it("F-19 AC-004 reads a stored order that fails its schema as invalid_document", async () => {
    const { database } = fakeDatabase();
    const repository = orders(database);
    await repository.put({ ...sample(), version: -1 }, null);
    expect(await repository.getByBooking(sample().bookingId)).toEqual({
      ok: false,
      error: { code: "invalid_document", documentType: "order" },
    });
  });
});
