import { validatePhotoDocument } from "@wcs/core";
import type { PhotoRepository } from "../types.js";
import { stored } from "./documents.js";
import { containerOf, type CosmosDatabase } from "./sdk.js";

// The Cosmos DB photo repository (F-17, decision 44): type `photo` in the
// `bookings` container. A write is conditional on the stored version: a create
// for a new photo, a replace on the etag just read for a stored one.

const oldestFirst = (
  a: { uploadedAt: string; id: string },
  b: { uploadedAt: string; id: string },
) =>
  a.uploadedAt < b.uploadedAt
    ? -1
    : a.uploadedAt > b.uploadedAt
      ? 1
      : a.id < b.id
        ? -1
        : a.id > b.id
          ? 1
          : 0;

const errorCode = (error: unknown) =>
  (error as { code?: unknown } | null)?.code;

export const createCosmosPhotoRepository = (
  db: CosmosDatabase,
): PhotoRepository => {
  const documents = stored(db, "photo", validatePhotoDocument);
  const container = db.container(containerOf("photo").id);
  const fail = (code: "unavailable" | "conflict") =>
    ({ ok: false, error: { code, documentType: "photo" } }) as const;
  return {
    get: documents.get,
    delete: documents.delete,
    async put(document, expectedVersion) {
      const item = container.item(document.id, "photo");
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
    async markDeleted(id, at) {
      const found = await documents.get(id);
      if (!found.ok) return found;
      const photo = found.value;
      if (photo === null || photo.deletedAt !== undefined) return found;
      return this.put(
        { ...photo, deletedAt: at, updatedAt: at, version: photo.version + 1 },
        photo.version,
      );
    },
    async listByBooking(bookingId, { offset, limit }) {
      const listed = await documents.query({
        query:
          "SELECT * FROM c WHERE c.type = @type AND c.bookingId = @bookingId",
        parameters: [
          { name: "@type", value: "photo" },
          { name: "@bookingId", value: bookingId },
        ],
      });
      if (!listed.ok) return listed;
      const own = [...listed.value].sort(oldestFirst);
      return {
        ok: true,
        value: { photos: own.slice(offset, offset + limit), total: own.length },
      };
    },
  };
};
