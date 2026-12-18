import { describe, expect, it } from "vitest";
import type { PaymentRepository } from "../../src/index";
import type { Make } from "./document-repositories";
import * as samples from "./samples";

// The contract suite of the payment repository (F-16): run against the
// in-memory implementation, the Cosmos DB one on a fake container and, in the
// emulator run, Cosmos DB itself.

const first = <T>(list: readonly T[]): T => {
  const [item] = list;
  if (item === undefined) throw new Error("no sample documents");
  return item;
};

export const paymentContract = (make: Make<PaymentRepository>) => {
  const putAll = async (repository: PaymentRepository) => {
    for (const payment of [...samples.payments].reverse()) {
      await repository.put(payment);
    }
  };

  describe("F-16 payment repository contract", () => {
    it("F-16 AC-020 reads a missing payment as not found, and a written one back equal", async () => {
      const repository = await make();
      await putAll(repository);
      expect(await repository.get("payment-missing")).toEqual({
        ok: true,
        value: null,
      });
      for (const payment of samples.payments) {
        expect(await repository.get(payment.id)).toEqual({
          ok: true,
          value: payment,
        });
      }
    });

    it("F-16 AC-020 finds a payment by its Checkout Session id, and none for an unknown one", async () => {
      const repository = await make();
      await putAll(repository);
      expect(await repository.getBySession("cs_2")).toEqual({
        ok: true,
        value: samples.payments[1],
      });
      expect(await repository.getBySession("cs_none")).toEqual({
        ok: true,
        value: null,
      });
    });

    it("F-23 AC-033 lists every payment in one read, oldest first then by id, and none when empty", async () => {
      const repository = await make();
      expect(await repository.list()).toEqual({ ok: true, value: [] });
      await putAll(repository);
      const listed = await repository.list();
      if (!listed.ok) throw new Error("list failed");
      expect(listed.value).toHaveLength(samples.payments.length);
      const times = listed.value.map((payment) => payment.createdAt);
      expect([...times].sort()).toEqual(times);
      expect(new Set(listed.value.map((p) => p.id))).toEqual(
        new Set(samples.payments.map((p) => p.id)),
      );
    });

    it("F-16 AC-033 lists the payments of a payment intent, and none for an unknown one", async () => {
      const repository = await make();
      const [sample] = samples.payments;
      if (sample === undefined) throw new Error("sample");
      const withIntent = { ...sample, stripePaymentIntentId: "pi_found" };
      await repository.put(withIntent);
      await repository.put({
        ...sample,
        id: "payment-other-intent",
        stripePaymentIntentId: "pi_other",
      });
      expect(await repository.listByPaymentIntent("pi_found")).toEqual({
        ok: true,
        value: [withIntent],
      });
      expect(await repository.listByPaymentIntent("pi_none")).toEqual({
        ok: true,
        value: [],
      });
    });

    it("F-16 AC-033 lists the payments of a booking, oldest first, and none for another", async () => {
      const repository = await make();
      await putAll(repository);
      expect(await repository.listByBooking("booking-a")).toEqual({
        ok: true,
        value: samples.payments.slice(0, 2),
      });
      expect(await repository.listByBooking("booking-none")).toEqual({
        ok: true,
        value: [],
      });
    });

    it("F-16 AC-022 stores a payment of a new Stripe event once", async () => {
      const repository = await make();
      const payment = first(samples.payments);
      expect(await repository.putIfAbsent(payment, "evt_1")).toEqual({
        ok: true,
        value: { applied: true, payment },
      });
      expect(await repository.get(payment.id)).toEqual({
        ok: true,
        value: payment,
      });
    });

    it("F-16 AC-022 a repeated Stripe event stores nothing and returns the payment it found", async () => {
      const repository = await make();
      const payment = first(samples.payments);
      await repository.putIfAbsent(payment, "evt_1");
      const changed = {
        ...payment,
        status: "failed" as const,
        updatedAt: "2026-12-11T10:00:00.000Z",
      };
      expect(await repository.putIfAbsent(changed, "evt_1")).toEqual({
        ok: true,
        value: { applied: false, payment },
      });
      expect(await repository.get(payment.id)).toEqual({
        ok: true,
        value: payment,
      });
    });

    it("F-16 AC-033 a later event updates the stored payment and keeps both event ids", async () => {
      const repository = await make();
      const payment = first(samples.payments);
      await repository.putIfAbsent(payment, "evt_1");
      const updated = {
        ...payment,
        stripeEventIds: ["evt_1", "evt_9"],
        status: "failed" as const,
      };
      expect(await repository.putIfAbsent(updated, "evt_9")).toEqual({
        ok: true,
        value: { applied: true, payment: updated },
      });
      expect(await repository.get(payment.id)).toEqual({
        ok: true,
        value: updated,
      });
    });
  });
};
