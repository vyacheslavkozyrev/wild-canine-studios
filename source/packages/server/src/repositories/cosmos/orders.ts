import { validateOrderDocument } from "@wcs/core";
import type { OrderRepository } from "../types.js";
import { stored } from "./documents.js";
import { containerOf, type CosmosDatabase } from "./sdk.js";

// The Cosmos DB order repository (F-19, decision 46): type `order` in the
// `bookings` container. A write is conditional on the stored version: a create
// for a new order, a replace on the etag just read for a stored one.

const errorCode = (error: unknown) =>
  (error as { code?: unknown } | null)?.code;

export const createCosmosOrderRepository = (
  db: CosmosDatabase,
): OrderRepository => {
  const documents = stored(db, "order", validateOrderDocument);
  const container = db.container(containerOf("order").id);
  const fail = (code: "unavailable" | "conflict") =>
    ({ ok: false, error: { code, documentType: "order" } }) as const;
  const one = async (query: string, name: string, value: string) => {
    const listed = await documents.query({
      query,
      parameters: [
        { name: "@type", value: "order" },
        { name, value },
      ],
    });
    return listed.ok
      ? ({ ok: true, value: listed.value[0] ?? null } as const)
      : listed;
  };
  return {
    getByBooking: (bookingId) =>
      one(
        "SELECT * FROM c WHERE c.type = @type AND c.bookingId = @bookingId",
        "@bookingId",
        bookingId,
      ),
    getBySession: (sessionId) =>
      one(
        "SELECT * FROM c WHERE c.type = @type AND (c.checkoutSessionId = @sessionId OR c.voided.sessionId = @sessionId)",
        "@sessionId",
        sessionId,
      ),
    async put(document, expectedVersion) {
      const item = container.item(document.id, "order");
      let resource: unknown;
      try {
        ({ resource } = await item.read());
      } catch (error) {
        if (errorCode(error) !== 404) return fail("unavailable");
      }
      try {
        if (resource === undefined) {
          if (expectedVersion !== null) return fail("conflict");
          await container.items.create(document);
          return { ok: true, value: document };
        }
        const checked = documents.check([resource]);
        const current = checked.ok ? checked.value[0] : undefined;
        const etag = (resource as { _etag?: unknown })._etag;
        if (current === undefined || typeof etag !== "string") {
          return fail("unavailable");
        }
        if (current.version !== expectedVersion) return fail("conflict");
        await item.replace(document, etag);
        return { ok: true, value: document };
      } catch (error) {
        const code = errorCode(error);
        return fail(
          code === 412 || code === 404 || code === 409
            ? "conflict"
            : "unavailable",
        );
      }
    },
  };
};
