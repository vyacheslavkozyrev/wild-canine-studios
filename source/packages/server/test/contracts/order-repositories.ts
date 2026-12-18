import { describe, expect, it } from "vitest";
import type { OrderRepository } from "../../src/index";
import type { Make } from "./document-repositories";
import * as samples from "./samples";

// The contract suite of the order repository (F-19): run against the
// in-memory implementation, the Cosmos DB one on a fake container and, in the
// emulator run, Cosmos DB itself.

const first = <T>(list: readonly T[]): T => {
  const [item] = list;
  if (item === undefined) throw new Error("no sample documents");
  return item;
};

const conflict = {
  ok: false,
  error: { code: "conflict", documentType: "order" },
};

export const orderContract = (make: Make<OrderRepository>) => {
  const putAll = async (repository: OrderRepository) => {
    for (const order of samples.orders) {
      await repository.put(order, null);
    }
  };

  describe("F-19 order repository contract", () => {
    it("F-19 AC-004 reads a missing order as not found, and a written one back equal by booking", async () => {
      const repository = await make();
      await putAll(repository);
      expect(await repository.getByBooking("booking-none")).toEqual({
        ok: true,
        value: null,
      });
      for (const order of samples.orders) {
        expect(await repository.getByBooking(order.bookingId)).toEqual({
          ok: true,
          value: order,
        });
      }
    });

    it("F-23 AC-033 lists every order in one read, by id, and none when empty", async () => {
      const repository = await make();
      expect(await repository.list()).toEqual({ ok: true, value: [] });
      await putAll(repository);
      const listed = await repository.list();
      if (!listed.ok) throw new Error("list failed");
      const ids = listed.value.map((order) => order.id);
      expect(ids).toEqual([...ids].sort());
      expect(new Set(ids)).toEqual(new Set(samples.orders.map((o) => o.id)));
    });

    it("F-19 AC-004 finds an order by its current or voided Checkout Session, and none for an unknown one", async () => {
      const repository = await make();
      await putAll(repository);
      for (const order of samples.orders) {
        expect(
          await repository.getBySession(order.checkoutSessionId ?? ""),
        ).toEqual({ ok: true, value: order });
        expect(
          await repository.getBySession(order.voided?.sessionId ?? ""),
        ).toEqual({ ok: true, value: order });
      }
      expect(await repository.getBySession("cs_unknown")).toEqual({
        ok: true,
        value: null,
      });
    });

    it("F-19 AC-044 refuses a create of an order already stored, and a replace of one not stored", async () => {
      const repository = await make();
      const order = first(samples.orders);
      await repository.put(order, null);
      expect(await repository.put(order, null)).toEqual(conflict);
      expect(
        await repository.put({ ...order, id: "order-new", bookingId: "n" }, 1),
      ).toEqual(conflict);
    });

    it("F-19 AC-044 replaces only on the stored version, and refuses a stale one", async () => {
      const repository = await make();
      const order = first(samples.orders);
      await repository.put(order, null);
      const changed = {
        ...order,
        updatedAt: "2026-12-11T11:00:00.000Z",
        version: 2,
      };
      expect(await repository.put(changed, 1)).toEqual({
        ok: true,
        value: changed,
      });
      const stale = {
        ...order,
        updatedAt: "2026-12-11T12:00:00.000Z",
        version: 2,
      };
      expect(await repository.put(stale, 1)).toEqual(conflict);
      expect(await repository.getByBooking(order.bookingId)).toEqual({
        ok: true,
        value: changed,
      });
    });

    it("F-19 AC-044 lets only one of two writes with the same expected version win", async () => {
      const repository = await make();
      const order = first(samples.orders);
      await repository.put(order, null);
      const [one, two] = await Promise.all([
        repository.put(
          { ...order, updatedAt: "2026-12-11T11:00:00.000Z", version: 2 },
          1,
        ),
        repository.put(
          { ...order, updatedAt: "2026-12-11T12:00:00.000Z", version: 2 },
          1,
        ),
      ]);
      expect([one.ok, two.ok].filter(Boolean)).toHaveLength(1);
    });
  });
};
