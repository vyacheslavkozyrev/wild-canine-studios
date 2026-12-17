import { BlobServiceClient } from "@azure/storage-blob";
import { AzureCliCredential, ManagedIdentityCredential } from "@azure/identity";
import { ORIGINALS_CONTAINER } from "./original-store.js";
import { PREVIEWS_CONTAINER } from "./preview-store.js";
import { zipBlobName, type DeliveryStore } from "../delivery/store.js";

// Deleting a booking's stored files (F-21 AC-031, AC-032, AC-033, AC-036): every
// original and preview under `<booking id>/` and the zip `<booking id>.zip`.
// Only these three places are touched: never another booking's prefix and
// never the `agreements` store. An error carries a code only, never a blob
// name, a storage address or the SDK message.

export type StorageDeleteResult =
  | { readonly ok: true; readonly deleted: number }
  | { readonly ok: false; readonly error: "unavailable" | "not_configured" };

export interface BookingStorageDeleter {
  /** Deletes the booking's originals, previews and zip; a missing blob counts as deleted. */
  deleteBooking(bookingId: string): Promise<StorageDeleteResult>;
}

export type PhotoContainerName =
  typeof ORIGINALS_CONTAINER | typeof PREVIEWS_CONTAINER;

/** What the deleter needs from the originals and previews containers; tests pass a fake. */
export interface PhotoBlobs {
  /** The names of the blobs whose name starts with `prefix` (none for a missing container). */
  list(container: PhotoContainerName, prefix: string): Promise<string[]>;
  deleteIfExists(container: PhotoContainerName, name: string): Promise<unknown>;
}

const PHOTO_CONTAINERS: readonly PhotoContainerName[] = [
  ORIGINALS_CONTAINER,
  PREVIEWS_CONTAINER,
];
const SAFE_BOOKING_ID = /^[A-Za-z0-9_-]+$/;

export function createBookingStorageDeleter(
  blobs: PhotoBlobs,
  deliveries: DeliveryStore,
): BookingStorageDeleter {
  return {
    async deleteBooking(bookingId) {
      if (!SAFE_BOOKING_ID.test(bookingId)) {
        return { ok: false, error: "unavailable" };
      }
      // The trailing slash keeps `abc` from matching `abcd/...`.
      const prefix = `${bookingId}/`;
      let deleted = 0;
      try {
        for (const container of PHOTO_CONTAINERS) {
          for (const name of await blobs.list(container, prefix)) {
            if (!name.startsWith(prefix)) continue;
            await blobs.deleteIfExists(container, name);
            deleted += 1;
          }
        }
      } catch {
        return { ok: false, error: "unavailable" };
      }
      const zip = await deliveries.deleteZip(zipBlobName(bookingId));
      if (!zip.ok) {
        return {
          ok: false,
          error:
            zip.error === "not_configured" ? "not_configured" : "unavailable",
        };
      }
      return { ok: true, deleted };
    },
  };
}

/** The deleter answering `not_configured`, used when no storage is set. */
export const notConfiguredBookingStorageDeleter: BookingStorageDeleter = {
  deleteBooking: async () => ({ ok: false, error: "not_configured" }),
};

export interface MemoryPhotoBlobs extends PhotoBlobs {
  /** Test helper: stores a blob. */
  put(container: PhotoContainerName, name: string): void;
  /** Test helper: the names left in a container. */
  names(container: PhotoContainerName): string[];
  /** Test helper: makes every later call fail, as a storage outage would. */
  failWith(error: Error | undefined): void;
}

/** The originals and previews in memory, for tests. */
export function createMemoryPhotoBlobs(): MemoryPhotoBlobs {
  const containers = new Map<PhotoContainerName, Set<string>>([
    [ORIGINALS_CONTAINER, new Set()],
    [PREVIEWS_CONTAINER, new Set()],
  ]);
  const of = (container: PhotoContainerName): Set<string> =>
    containers.get(container) ?? new Set();
  let failure: Error | undefined;
  return {
    put: (container, name) => void of(container).add(name),
    names: (container) => [...of(container)],
    failWith: (error) => {
      failure = error;
    },
    async list(container, prefix) {
      if (failure !== undefined) throw failure;
      return [...of(container)].filter((name) => name.startsWith(prefix));
    },
    async deleteIfExists(container, name) {
      if (failure !== undefined) throw failure;
      of(container).delete(name);
    },
  };
}

export function photoBlobsOf(service: BlobServiceClient): PhotoBlobs {
  return {
    async list(container, prefix) {
      const names: string[] = [];
      try {
        for await (const blob of service
          .getContainerClient(container)
          .listBlobsFlat({ prefix })) {
          names.push(blob.name);
        }
      } catch (error) {
        const missing =
          typeof error === "object" &&
          error !== null &&
          "statusCode" in error &&
          error.statusCode === 404;
        if (!missing) throw error;
      }
      return names;
    },
    deleteIfExists: (container, name) =>
      service
        .getContainerClient(container)
        .getBlockBlobClient(name)
        .deleteIfExists(),
  };
}

/**
 * Builds the deleter from the same settings as the stores: a connection string
 * (Azurite) wins, else the endpoint with the managed identity (or the Azure
 * CLI); with neither, or a malformed setting, every call answers
 * `not_configured`.
 */
export function createBookingStorageDeleterFromEnv(
  env: Readonly<Record<string, string | undefined>>,
  deliveries: DeliveryStore,
): BookingStorageDeleter {
  const value = (name: string): string | undefined => {
    const text = env[name]?.trim();
    return text === undefined || text === "" ? undefined : text;
  };
  try {
    const connection = value("PHOTOS_BLOB_CONNECTION");
    if (connection !== undefined) {
      return createBookingStorageDeleter(
        photoBlobsOf(BlobServiceClient.fromConnectionString(connection)),
        deliveries,
      );
    }
    const endpoint = value("PHOTOS_BLOB_ENDPOINT");
    if (endpoint === undefined) return notConfiguredBookingStorageDeleter;
    new URL(endpoint);
    const cli = value("COSMOS_AUTH") === "azure-cli";
    const clientId = cli ? undefined : value("AZURE_CLIENT_ID");
    if (!cli && clientId === undefined) {
      return notConfiguredBookingStorageDeleter;
    }
    const service = new BlobServiceClient(
      endpoint,
      clientId === undefined
        ? new AzureCliCredential()
        : new ManagedIdentityCredential({ clientId }),
    );
    return createBookingStorageDeleter(photoBlobsOf(service), deliveries);
  } catch {
    // A malformed setting is a setting problem; the SDK's message is dropped.
    return notConfiguredBookingStorageDeleter;
  }
}
