import { describe, expect, it } from "vitest";
import {
  createCosmosPaymentRepository as payments,
  createCosmosReleaseRepository as releases,
  createCosmosSignatureRequestRepository as signatureRequests,
} from "../src/repositories/cosmos/documents";
import {
  createMemoryPaymentRepository,
  createMemoryPhotoRepository,
  createMemoryReleaseRepository,
  createMemoryRepositories,
  createMemorySignatureRequestRepository,
} from "../src/index";
import { createCosmosPhotoRepository as photos } from "../src/repositories/cosmos/photos";
import type { CosmosDatabase } from "../src/repositories/cosmos/sdk";
import {
  releaseContract,
  signatureRequestContract,
} from "./contracts/release-repositories";
import { paymentContract } from "./contracts/payment-repositories";
import { photoContract } from "./contracts/photo-repositories";
import * as samples from "./contracts/samples";

describe("F-15 in-memory release repositories", () => {
  releaseContract(createMemoryReleaseRepository);
  signatureRequestContract(createMemorySignatureRequestRepository);

  it("F-15 AC-039 the set of repositories holds both", () => {
    const repositories = createMemoryRepositories();
    expect(typeof repositories.releases.get).toBe("function");
    expect(typeof repositories.signatureRequests.putIfPending).toBe("function");
  });
});

// A fake of the SDK's database: documents per container and id, with etags,
// queries answered by their parameters, and a failure on demand.
function fakeDatabase(failWith?: unknown) {
  const calls: { container: string; operation: string }[] = [];
  const stored = new Map<string, object>();
  // Every write moves the etag of its document, as Cosmos DB does.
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
          if (!stored.delete(`${container}/${id}`)) {
            throw Object.assign(new Error("gone"), { code: 404 });
          }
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
                    const field = (doc as Record<string, unknown>)[
                      name.slice(1)
                    ];
                    return Array.isArray(field)
                      ? field.includes(value)
                      : field === value;
                  }),
              )
              .map(([key, doc]) => ({ ...doc, _etag: etagOf(key), _ts: 1 }));
            return { resources };
          },
        }),
        upsert: async (body) => {
          calls.push({ container, operation: "upsert" });
          fail();
          const { id } = body as { id: string };
          write(`${container}/${id}`, body);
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

const on =
  <Repository>(make: (database: CosmosDatabase) => Repository) =>
  () =>
    make(fakeDatabase().database);

describe("F-15 Cosmos DB release repositories on a fake container", () => {
  releaseContract(on(releases));
  signatureRequestContract(on(signatureRequests));

  it("F-15 AC-022 reads and writes only in the bookings container", async () => {
    const { database, calls } = fakeDatabase();
    const [request] = samples.signatureRequests;
    const [release] = samples.releases;
    if (request === undefined || release === undefined) throw new Error("none");
    await signatureRequests(database).put(request);
    await signatureRequests(database).putIfPending({
      ...request,
      status: "signed",
      releaseId: "r",
    });
    await releases(database).put(release);
    expect(new Set(calls.map(({ container }) => container))).toEqual(
      new Set(["bookings"]),
    );
  });

  it("F-15 AC-022 reports a failed conditional write as unavailable without its detail", async () => {
    const { database } = fakeDatabase(new Error("secret detail"));
    const [request] = samples.signatureRequests;
    if (request === undefined) throw new Error("none");
    const result = await signatureRequests(database).putIfPending({
      ...request,
      status: "signed",
      releaseId: "r",
    });
    expect(result).toEqual({
      ok: false,
      error: { code: "unavailable", documentType: "signatureRequest" },
    });
  });

  it("F-15 AC-011 reads a stored release that fails its schema as invalid_document", async () => {
    const { database } = fakeDatabase();
    const [release] = samples.releases;
    if (release === undefined) throw new Error("none");
    const repository = releases(database);
    await repository.put({ ...release, choice: "nonsense" } as never);
    expect(await repository.get(release.id)).toEqual({
      ok: false,
      error: { code: "invalid_document", documentType: "release" },
    });
  });
});

describe("F-16 payment repositories", () => {
  paymentContract(createMemoryPaymentRepository);
  paymentContract(on(payments));

  it("F-16 AC-022 the set of repositories holds the payment repository", () => {
    expect(typeof createMemoryRepositories().payments.putIfAbsent).toBe(
      "function",
    );
  });

  it("F-16 AC-022 reads and writes payments only in the bookings container", async () => {
    const { database, calls } = fakeDatabase();
    const repository = payments(database);
    const payment = samples.payments[0];
    if (payment === undefined) throw new Error("none");
    await repository.putIfAbsent(payment, "evt_1");
    await repository.getBySession("cs_1");
    expect(new Set(calls.map(({ container }) => container))).toEqual(
      new Set(["bookings"]),
    );
  });

  it("F-16 AC-022 replaces a stored payment on the etag just read for a later event", async () => {
    const { database } = fakeDatabase();
    const repository = payments(database);
    const payment = samples.payments[0];
    if (payment === undefined) throw new Error("none");
    await repository.putIfAbsent(payment, "evt_1");
    const later = { ...payment, stripeEventIds: ["evt_1", "evt_2"] };
    expect(await repository.putIfAbsent(later, "evt_2")).toEqual({
      ok: true,
      value: { applied: true, payment: later },
    });
  });

  it("F-16 AC-022 refuses a create that lost the race, and a replace on a stale etag, as conflict", async () => {
    const { database } = fakeDatabase();
    const payment = samples.payments[0];
    if (payment === undefined) throw new Error("none");
    await payments(database).put(payment);
    const stale = (read: () => Promise<{ resource: unknown }>) =>
      ({
        container: (id: string) => {
          const container = database.container(id);
          return {
            ...container,
            item: (...args: Parameters<typeof container.item>) => ({
              ...container.item(...args),
              read,
            }),
          };
        },
      }) as unknown as CosmosDatabase;
    const conflict = {
      ok: false,
      error: { code: "conflict", documentType: "payment" },
    };
    const next = { ...payment, stripeEventIds: ["evt_2"] };
    // The payment was written after the read that found nothing: create fails.
    const missed = stale(async () => ({ resource: undefined }));
    expect(await payments(missed).putIfAbsent(next, "evt_2")).toEqual(conflict);
    // The payment changed after the read: the stale etag fails.
    const old = stale(async () => ({
      resource: { ...payment, _etag: "old", _ts: 1 },
    }));
    expect(await payments(old).putIfAbsent(next, "evt_2")).toEqual(conflict);
  });

  it("F-16 AC-022 reports a failed write as unavailable without its detail", async () => {
    const { database } = fakeDatabase(new Error("secret detail"));
    const payment = samples.payments[0];
    if (payment === undefined) throw new Error("none");
    expect(await payments(database).putIfAbsent(payment, "evt_1")).toEqual({
      ok: false,
      error: { code: "unavailable", documentType: "payment" },
    });
  });
});

describe("F-17 photo repositories", () => {
  photoContract(createMemoryPhotoRepository);
  photoContract(on(photos));

  it("F-17 AC-008 the set of repositories holds the photo repository", () => {
    expect(typeof createMemoryRepositories().photos.listByBooking).toBe(
      "function",
    );
  });

  it("F-17 AC-008 reads and writes photos only in the bookings container", async () => {
    const { database, calls } = fakeDatabase();
    const repository = photos(database);
    const photo = samples.photos[0];
    if (photo === undefined) throw new Error("none");
    await repository.put(photo, null);
    await repository.listByBooking(photo.bookingId, { offset: 0, limit: 5 });
    expect(new Set(calls.map(({ container }) => container))).toEqual(
      new Set(["bookings"]),
    );
  });

  it("F-17 AC-024 refuses a create that lost the race, and a replace on a stale etag, as conflict", async () => {
    const { database } = fakeDatabase();
    const photo = samples.photos[0];
    if (photo === undefined) throw new Error("none");
    await photos(database).put(photo, null);
    const stale = (read: () => Promise<{ resource: unknown }>) =>
      ({
        container: (id: string) => {
          const container = database.container(id);
          return {
            ...container,
            item: (...args: Parameters<typeof container.item>) => ({
              ...container.item(...args),
              read,
            }),
          };
        },
      }) as unknown as CosmosDatabase;
    const conflict = {
      ok: false,
      error: { code: "conflict", documentType: "photo" },
    };
    const next = { ...photo, state: "processing", version: 2 } as const;
    expect(
      await photos(stale(async () => ({ resource: undefined }))).put(
        next,
        null,
      ),
    ).toEqual(conflict);
    const old = stale(async () => ({
      resource: { ...photo, _etag: "old", _ts: 1 },
    }));
    expect(await photos(old).put(next, 1)).toEqual(conflict);
  });

  it("F-17 AC-008 reports a failed write as unavailable without its detail", async () => {
    const { database } = fakeDatabase(new Error("secret detail"));
    const photo = samples.photos[0];
    if (photo === undefined) throw new Error("none");
    expect(await photos(database).put(photo, null)).toEqual({
      ok: false,
      error: { code: "unavailable", documentType: "photo" },
    });
  });
});
