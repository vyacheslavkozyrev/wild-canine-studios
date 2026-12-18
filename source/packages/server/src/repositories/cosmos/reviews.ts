import { validateReviewDocument } from "@wcs/core";
import type { ReviewRepository } from "../types.js";
import { stored } from "./documents.js";
import { containerOf, type CosmosDatabase } from "./sdk.js";

// The Cosmos DB review repository (F-22, decision 49): type `review` in the
// `bookings` container. A write is conditional on the stored version: a create
// for a new review, a replace on the etag just read for a stored one.

const errorCode = (error: unknown) =>
  (error as { code?: unknown } | null)?.code;

export const createCosmosReviewRepository = (
  db: CosmosDatabase,
): ReviewRepository => {
  const documents = stored(db, "review", validateReviewDocument);
  const container = db.container(containerOf("review").id);
  const fail = (code: "unavailable" | "conflict") =>
    ({ ok: false, error: { code, documentType: "review" } }) as const;
  const where = async (
    field: "bookingId" | "invitationTokenHash",
    value: string,
  ) => {
    const listed = await documents.query({
      query: `SELECT * FROM c WHERE c.type = @type AND c.${field} = @${field}`,
      parameters: [
        { name: "@type", value: "review" },
        { name: `@${field}`, value },
      ],
    });
    return listed.ok
      ? ({ ok: true, value: listed.value[0] ?? null } as const)
      : listed;
  };
  return {
    get: (id) => documents.get(id),
    getByBooking: (bookingId) => where("bookingId", bookingId),
    getByTokenHash: (hash) => where("invitationTokenHash", hash),
    async list() {
      const listed = await documents.query({
        query: "SELECT * FROM c WHERE c.type = @type",
        parameters: [{ name: "@type", value: "review" }],
      });
      return listed.ok
        ? {
            ok: true,
            value: [...listed.value].sort((a, b) =>
              a.bookingId < b.bookingId
                ? -1
                : a.bookingId > b.bookingId
                  ? 1
                  : 0,
            ),
          }
        : listed;
    },
    async put(document, expectedVersion) {
      const item = container.item(document.id, "review");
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
