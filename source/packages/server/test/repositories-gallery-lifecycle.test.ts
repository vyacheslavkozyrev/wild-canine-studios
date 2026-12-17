import { describe, expect, it } from "vitest";
import type { PaymentDocument } from "@wcs/core";
import {
  createMemoryGalleryRepository,
  createMemoryPaymentRepository,
  createMemoryPhotoRepository,
} from "../src/index";
import { createCosmosPaymentRepository } from "../src/repositories/cosmos/documents";
import { createCosmosGalleryRepository } from "../src/repositories/cosmos/galleries";
import { createCosmosPhotoRepository } from "../src/repositories/cosmos/photos";
import type { CosmosDatabase } from "../src/repositories/cosmos/sdk";
import * as samples from "./contracts/samples";

// A fake of the SDK's database for the gallery documents: etags that move with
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
                  query.parameters.every(
                    ({ name, value }) =>
                      (doc as Record<string, unknown>)[name.slice(1)] === value,
                  ),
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

const AT = "2027-01-01T00:00:00.000Z";

const implementations = {
  memory: () => ({
    galleries: createMemoryGalleryRepository(),
    photos: createMemoryPhotoRepository(),
    payments: createMemoryPaymentRepository(),
  }),
  cosmos: () => {
    const { database } = fakeDatabase();
    return {
      galleries: createCosmosGalleryRepository(database),
      photos: createCosmosPhotoRepository(database),
      payments: createCosmosPaymentRepository(database),
    };
  },
};

const restoring = (id: string, bookingId: string, at: string) =>
  ({
    ...(samples.payments[0] as PaymentDocument),
    id,
    bookingId,
    kind: "restoring",
    stripeCheckoutSessionId: `cs_${id}`,
    stripeEventIds: [`evt_${id}`],
    createdAt: at,
    updatedAt: at,
  }) satisfies PaymentDocument;

describe.each(Object.entries(implementations))(
  "F-21 lifecycle repositories (%s)",
  (_name, make) => {
    it("F-21 AC-004 lists every gallery by booking id", async () => {
      const { galleries } = make();
      for (const gallery of [...samples.galleries].reverse()) {
        await galleries.put(gallery, null);
      }
      expect(await galleries.list()).toEqual({
        ok: true,
        value: samples.galleries,
      });
    });

    it("F-21 AC-004 lists no gallery when none is stored", async () => {
      expect(await make().galleries.list()).toEqual({ ok: true, value: [] });
    });

    it("F-21 AC-036 marks a photo deleted and keeps its record", async () => {
      const { photos } = make();
      for (const photo of samples.photos) await photos.put(photo, null);
      const marked = await photos.markDeleted("photo-1", AT);
      expect(marked).toMatchObject({
        ok: true,
        value: { id: "photo-1", deletedAt: AT, version: 2 },
      });
      expect(await photos.get("photo-1")).toEqual(marked);
      expect(await photos.get("photo-2")).toEqual({
        ok: true,
        value: samples.photos[1],
      });
    });

    it("F-21 AC-036 marking a photo twice changes nothing the second time", async () => {
      const { photos } = make();
      for (const photo of samples.photos) await photos.put(photo, null);
      const first = await photos.markDeleted("photo-1", AT);
      expect(
        await photos.markDeleted("photo-1", "2027-02-01T00:00:00.000Z"),
      ).toEqual(first);
    });

    it("F-21 AC-036 a photo that is not stored answers null", async () => {
      expect(await make().photos.markDeleted("photo-none", AT)).toEqual({
        ok: true,
        value: null,
      });
    });

    it("F-21 AC-024 lists only the restoring payments of a booking, oldest first", async () => {
      const { payments } = make();
      for (const payment of samples.payments) await payments.put(payment);
      await payments.put(
        restoring("r2", "booking-a", "2027-01-03T00:00:00.000Z"),
      );
      await payments.put(
        restoring("r1", "booking-a", "2027-01-02T00:00:00.000Z"),
      );
      await payments.put(
        restoring("r3", "booking-b", "2027-01-02T00:00:00.000Z"),
      );
      const listed = await payments.listRestoringByBooking("booking-a");
      expect(listed.ok && listed.value.map((p) => p.id)).toEqual(["r1", "r2"]);
      expect(await payments.listRestoringByBooking("booking-none")).toEqual({
        ok: true,
        value: [],
      });
    });

    it("F-21 AC-024 finds a restoring payment by its Checkout session", async () => {
      const { payments } = make();
      await payments.put(
        restoring("r1", "booking-a", "2027-01-02T00:00:00.000Z"),
      );
      expect(await payments.getBySession("cs_r1")).toMatchObject({
        ok: true,
        value: { id: "r1", kind: "restoring" },
      });
    });
  },
);

describe("F-21 lifecycle repositories on the Cosmos fake", () => {
  it("F-21 AC-004 reports a failed list as unavailable", async () => {
    const { database } = fakeDatabase(new Error("secret detail"));
    expect(await createCosmosGalleryRepository(database).list()).toEqual({
      ok: false,
      error: { code: "unavailable", documentType: "gallery" },
    });
  });
});
