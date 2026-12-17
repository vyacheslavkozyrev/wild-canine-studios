import {
  BlobSASPermissions,
  BlobServiceClient,
  generateBlobSASQueryParameters,
  StorageSharedKeyCredential,
} from "@azure/storage-blob";
import { AzureCliCredential, ManagedIdentityCredential } from "@azure/identity";
import { Readable } from "node:stream";
import { ORIGINALS_CONTAINER } from "../photos/original-store.js";
import {
  attachmentDisposition,
  deliveryDone,
  deliveryFailed,
  DELIVERIES_CONTAINER,
  downloadLinkWindow,
  isDownloadableOriginal,
  isZipBlobName,
  notConfiguredDeliveryStore,
  zipTempName,
  type DeliveryStore,
} from "./store.js";

// The Blob Storage delivery store (F-20 AC-002, AC-009, AC-017, AC-020): in
// Azure with the managed identity and a user-delegation SAS; locally with
// Azurite's connection string and its shared key.

export type DeliveryContainerName =
  typeof ORIGINALS_CONTAINER | typeof DELIVERIES_CONTAINER;

/** What the store needs from the storage account; tests pass a fake. */
export interface DeliveryBlobs {
  /** Creates the `deliveries` container when missing (Azurite only). */
  ensure?(): Promise<unknown>;
  /** A read-only SAS link for one blob with the given content disposition. */
  readUrl(
    container: DeliveryContainerName,
    blobName: string,
    disposition: string,
    startsOn: Date,
    expiresOn: Date,
  ): Promise<string>;
  exists(container: DeliveryContainerName, blobName: string): Promise<boolean>;
  open(blobName: string): Promise<AsyncIterable<Uint8Array>>;
  /** Writes the source to a `deliveries` blob; gives the size in bytes. */
  upload(blobName: string, source: AsyncIterable<Uint8Array>): Promise<number>;
  /** Gives `from` the name `to` (replacing it) and removes `from`. */
  rename(from: string, to: string): Promise<unknown>;
  deleteIfExists(blobName: string): Promise<unknown>;
}

function isMissing(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "statusCode" in error &&
    error.statusCode === 404
  );
}

export function createBlobDeliveryStore(blobs: DeliveryBlobs): DeliveryStore {
  async function link(
    container: DeliveryContainerName,
    blobName: string,
    downloadName: string,
    now: Date,
  ) {
    try {
      if (!(await blobs.exists(container, blobName))) {
        return deliveryFailed("not_found");
      }
      const { startsOn, expiresOn } = downloadLinkWindow(now);
      return deliveryDone(
        await blobs.readUrl(
          container,
          blobName,
          attachmentDisposition(downloadName),
          startsOn,
          expiresOn,
        ),
      );
    } catch {
      return deliveryFailed("unavailable");
    }
  }
  return {
    async originalReadLink(blobName, downloadName, now) {
      if (!isDownloadableOriginal(blobName)) return deliveryFailed("not_found");
      return link(ORIGINALS_CONTAINER, blobName, downloadName, now);
    },
    async zipReadLink(zipName, downloadName, now) {
      if (!isZipBlobName(zipName)) return deliveryFailed("not_found");
      return link(DELIVERIES_CONTAINER, zipName, downloadName, now);
    },
    async openOriginalStream(blobName) {
      if (!isDownloadableOriginal(blobName)) return deliveryFailed("not_found");
      try {
        return deliveryDone(await blobs.open(blobName));
      } catch (error) {
        return deliveryFailed(isMissing(error) ? "not_found" : "unavailable");
      }
    },
    async deleteZip(zipName) {
      if (!isZipBlobName(zipName)) return deliveryFailed("not_found");
      try {
        await blobs.deleteIfExists(zipName);
        await blobs.deleteIfExists(zipTempName(zipName));
        return deliveryDone(undefined);
      } catch {
        return deliveryFailed("unavailable");
      }
    },
    async writeZip(zipName, source) {
      if (!isZipBlobName(zipName)) return deliveryFailed("unavailable");
      const temp = zipTempName(zipName);
      try {
        await blobs.ensure?.();
        const size = await blobs.upload(temp, source);
        await blobs.rename(temp, zipName);
        return deliveryDone({ size });
      } catch {
        try {
          await blobs.deleteIfExists(temp);
        } catch {
          // The next run replaces a leftover temporary blob.
        }
        return deliveryFailed("unavailable");
      }
    },
  };
}

/**
 * Streams the source into the blob and gives its size. The SDK's pooled
 * buffer copies from Node `Buffer` pieces only, so each `Uint8Array` piece is
 * handed over as a `Buffer` view of the same memory.
 */
export async function uploadCounted(
  client: { uploadStream(stream: Readable): Promise<unknown> },
  source: AsyncIterable<Uint8Array>,
): Promise<number> {
  let size = 0;
  const counted = async function* () {
    for await (const chunk of source) {
      size += chunk.byteLength;
      yield Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength);
    }
  };
  await client.uploadStream(Readable.from(counted()));
  return size;
}

function blobsOf(
  service: BlobServiceClient,
  sign: (
    container: DeliveryContainerName,
    blobName: string,
    disposition: string,
    startsOn: Date,
    expiresOn: Date,
  ) => Promise<string>,
  createMissing: boolean,
): DeliveryBlobs {
  const originals = service.getContainerClient(ORIGINALS_CONTAINER);
  const deliveries = service.getContainerClient(DELIVERIES_CONTAINER);
  const clientOf = (container: DeliveryContainerName) =>
    container === ORIGINALS_CONTAINER ? originals : deliveries;
  return {
    ...(createMissing ? { ensure: () => deliveries.createIfNotExists() } : {}),
    async readUrl(container, blobName, disposition, startsOn, expiresOn) {
      const sas = await sign(
        container,
        blobName,
        disposition,
        startsOn,
        expiresOn,
      );
      return `${clientOf(container).getBlockBlobClient(blobName).url}?${sas}`;
    },
    exists: (container, blobName) =>
      clientOf(container).getBlockBlobClient(blobName).exists(),
    async open(blobName) {
      const response = await originals.getBlockBlobClient(blobName).download();
      const body = response.readableStreamBody;
      if (body === undefined) throw new Error("no_body");
      return Readable.from(body) as AsyncIterable<Uint8Array>;
    },
    upload: (blobName, source) =>
      uploadCounted(deliveries.getBlockBlobClient(blobName), source),
    async rename(from, to) {
      const target = deliveries.getBlockBlobClient(to);
      const source = deliveries.getBlockBlobClient(from);
      const poller = await target.beginCopyFromURL(source.url);
      await poller.pollUntilDone();
      await source.deleteIfExists();
    },
    deleteIfExists: (blobName) =>
      deliveries.getBlockBlobClient(blobName).deleteIfExists(),
  };
}

// Read only: no write, list or delete right, one blob, attachment disposition.
const sasOptions = (
  container: DeliveryContainerName,
  blobName: string,
  disposition: string,
  startsOn: Date,
  expiresOn: Date,
) => ({
  containerName: container,
  blobName,
  permissions: BlobSASPermissions.parse("r"),
  startsOn,
  expiresOn,
  contentDisposition: disposition,
});

/** Azure: the managed identity (`clientId`), or the Azure CLI when undefined. */
export function createBlobDeliveryStoreFromEndpoint(
  endpoint: string,
  clientId: string | undefined,
): DeliveryStore {
  const service = new BlobServiceClient(
    endpoint,
    clientId === undefined
      ? new AzureCliCredential()
      : new ManagedIdentityCredential({ clientId }),
  );
  return createBlobDeliveryStore(
    blobsOf(
      service,
      async (container, blobName, disposition, startsOn, expiresOn) => {
        const key = await service.getUserDelegationKey(startsOn, expiresOn);
        return generateBlobSASQueryParameters(
          sasOptions(container, blobName, disposition, startsOn, expiresOn),
          key,
          service.accountName,
        ).toString();
      },
      false,
    ),
  );
}

/** Azurite or any account with a connection string (shared key). */
export function createBlobDeliveryStoreFromConnection(
  connection: string,
): DeliveryStore {
  const service = BlobServiceClient.fromConnectionString(connection);
  const credential = service.credential;
  if (!(credential instanceof StorageSharedKeyCredential)) {
    throw new Error("PHOTOS_BLOB_CONNECTION has no account key");
  }
  return createBlobDeliveryStore(
    blobsOf(
      service,
      async (container, blobName, disposition, startsOn, expiresOn) =>
        generateBlobSASQueryParameters(
          sasOptions(container, blobName, disposition, startsOn, expiresOn),
          credential,
        ).toString(),
      true,
    ),
  );
}

/**
 * Builds the store from the same settings as the original store:
 * `PHOTOS_BLOB_CONNECTION` (Azurite, local) wins; otherwise
 * `PHOTOS_BLOB_ENDPOINT` with `AZURE_CLIENT_ID` (or the Azure CLI when
 * `COSMOS_AUTH=azure-cli`); with neither, or a malformed setting, every call
 * answers `not_configured`.
 */
export function createDeliveryStore(
  env: Readonly<Record<string, string | undefined>>,
): DeliveryStore {
  const value = (name: string): string | undefined => {
    const text = env[name]?.trim();
    return text === undefined || text === "" ? undefined : text;
  };
  try {
    const connection = value("PHOTOS_BLOB_CONNECTION");
    if (connection !== undefined) {
      return createBlobDeliveryStoreFromConnection(connection);
    }
    const endpoint = value("PHOTOS_BLOB_ENDPOINT");
    if (endpoint === undefined) return notConfiguredDeliveryStore;
    new URL(endpoint);
    const cli = value("COSMOS_AUTH") === "azure-cli";
    const clientId = cli ? undefined : value("AZURE_CLIENT_ID");
    if (!cli && clientId === undefined) return notConfiguredDeliveryStore;
    return createBlobDeliveryStoreFromEndpoint(endpoint, clientId);
  } catch {
    // A malformed setting is a setting problem; the SDK's message is dropped.
    return notConfiguredDeliveryStore;
  }
}
