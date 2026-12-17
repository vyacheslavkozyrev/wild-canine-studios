import { validateGalleryDocument } from "@wcs/core";
import type { GalleryRepository } from "../types.js";
import { stored } from "./documents.js";
import { containerOf, type CosmosDatabase } from "./sdk.js";

// The Cosmos DB gallery repository (F-18, decision 45): type `gallery` in the
// `bookings` container. A write is conditional on the stored version: a create
// for a new gallery, a replace on the etag just read for a stored one.

const errorCode = (error: unknown) =>
  (error as { code?: unknown } | null)?.code;

export const createCosmosGalleryRepository = (
  db: CosmosDatabase,
): GalleryRepository => {
  const documents = stored(db, "gallery", validateGalleryDocument);
  const container = db.container(containerOf("gallery").id);
  const fail = (code: "unavailable" | "conflict") =>
    ({ ok: false, error: { code, documentType: "gallery" } }) as const;
  const where = async (field: "bookingId" | "linkTokenHash", value: string) => {
    const listed = await documents.query({
      query: `SELECT * FROM c WHERE c.type = @type AND c.${field} = @${field}`,
      parameters: [
        { name: "@type", value: "gallery" },
        { name: `@${field}`, value },
      ],
    });
    return listed.ok
      ? ({ ok: true, value: listed.value[0] ?? null } as const)
      : listed;
  };
  return {
    getByBooking: (bookingId) => where("bookingId", bookingId),
    getByLinkTokenHash: (hash) => where("linkTokenHash", hash),
    async list() {
      const listed = await documents.query({
        query: "SELECT * FROM c WHERE c.type = @type",
        parameters: [{ name: "@type", value: "gallery" }],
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
      const item = container.item(document.id, "gallery");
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
