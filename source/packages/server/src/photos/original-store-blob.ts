import {
  BlobSASPermissions,
  BlobServiceClient,
  generateBlobSASQueryParameters,
  StorageSharedKeyCredential,
} from "@azure/storage-blob";
import { AzureCliCredential, ManagedIdentityCredential } from "@azure/identity";
import {
  isOriginalBlobName,
  notConfiguredOriginalStore,
  ORIGINALS_CONTAINER,
  originalDone,
  originalFailed,
  uploadLinkWindow,
  type OriginalStore,
} from "./original-store.js";

// The Blob Storage original store (F-17 AC-007, AC-027, AC-047): in Azure with
// the managed identity and a user-delegation SAS; locally with Azurite's
// connection string and its shared key.

/** What the store needs from the container; tests pass a fake. */
export interface OriginalContainer {
  /**
   * Creates the container when missing. Given only for Azurite (connection
   * string); in Azure the infrastructure owns the container and this is absent.
   */
  ensure?(): Promise<unknown>;
  /** A write-only SAS link for one blob. */
  writeUrl(blobName: string, startsOn: Date, expiresOn: Date): Promise<string>;
  size(blobName: string): Promise<number>;
  download(blobName: string): Promise<Uint8Array>;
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

export function createBlobOriginalStore(
  container: OriginalContainer,
): OriginalStore {
  return {
    async issueUploadUrl(blobName, now) {
      if (!isOriginalBlobName(blobName)) return originalFailed("unavailable");
      try {
        const { startsOn, expiresOn } = uploadLinkWindow(now);
        await container.ensure?.();
        return originalDone(
          await container.writeUrl(blobName, startsOn, expiresOn),
        );
      } catch {
        return originalFailed("unavailable");
      }
    },
    async stat(blobName) {
      if (!isOriginalBlobName(blobName)) return originalFailed("not_found");
      try {
        return originalDone({ size: await container.size(blobName) });
      } catch (error) {
        return originalFailed(isMissing(error) ? "not_found" : "unavailable");
      }
    },
    async read(blobName) {
      if (!isOriginalBlobName(blobName)) return originalFailed("not_found");
      try {
        return originalDone(await container.download(blobName));
      } catch (error) {
        return originalFailed(isMissing(error) ? "not_found" : "unavailable");
      }
    },
    async delete(blobName) {
      if (!isOriginalBlobName(blobName)) return originalFailed("not_found");
      try {
        await container.deleteIfExists(blobName);
        return originalDone(undefined);
      } catch {
        return originalFailed("unavailable");
      }
    },
  };
}

function containerOf(
  service: BlobServiceClient,
  sign: (blobName: string, startsOn: Date, expiresOn: Date) => Promise<string>,
  createMissing: boolean,
): OriginalContainer {
  const client = service.getContainerClient(ORIGINALS_CONTAINER);
  return {
    ...(createMissing ? { ensure: () => client.createIfNotExists() } : {}),
    async writeUrl(blobName, startsOn, expiresOn) {
      const sas = await sign(blobName, startsOn, expiresOn);
      return `${client.getBlockBlobClient(blobName).url}?${sas}`;
    },
    size: async (blobName) =>
      (await client.getBlockBlobClient(blobName).getProperties())
        .contentLength ?? 0,
    download: async (blobName) =>
      new Uint8Array(
        await client.getBlockBlobClient(blobName).downloadToBuffer(),
      ),
    deleteIfExists: (blobName) =>
      client.getBlockBlobClient(blobName).deleteIfExists(),
  };
}

// Write only: no read, list or delete right, one blob.
const sasOptions = (blobName: string, startsOn: Date, expiresOn: Date) => ({
  containerName: ORIGINALS_CONTAINER,
  blobName,
  permissions: BlobSASPermissions.parse("w"),
  startsOn,
  expiresOn,
});

/** Azure: the managed identity (`clientId`), or the Azure CLI when undefined. */
export function createBlobOriginalStoreFromEndpoint(
  endpoint: string,
  clientId: string | undefined,
): OriginalStore {
  const service = new BlobServiceClient(
    endpoint,
    clientId === undefined
      ? new AzureCliCredential()
      : new ManagedIdentityCredential({ clientId }),
  );
  return createBlobOriginalStore(
    containerOf(
      service,
      async (blobName, startsOn, expiresOn) => {
        const key = await service.getUserDelegationKey(startsOn, expiresOn);
        return generateBlobSASQueryParameters(
          sasOptions(blobName, startsOn, expiresOn),
          key,
          service.accountName,
        ).toString();
      },
      false,
    ),
  );
}

/** Azurite or any account with a connection string (shared key). */
export function createBlobOriginalStoreFromConnection(
  connection: string,
): OriginalStore {
  const service = BlobServiceClient.fromConnectionString(connection);
  const credential = service.credential;
  if (!(credential instanceof StorageSharedKeyCredential)) {
    throw new Error("PHOTOS_BLOB_CONNECTION has no account key");
  }
  return createBlobOriginalStore(
    containerOf(
      service,
      async (blobName, startsOn, expiresOn) =>
        generateBlobSASQueryParameters(
          sasOptions(blobName, startsOn, expiresOn),
          credential,
        ).toString(),
      true,
    ),
  );
}

/**
 * Builds the store from the environment: `PHOTOS_BLOB_CONNECTION` (Azurite,
 * local) wins; otherwise `PHOTOS_BLOB_ENDPOINT` with the managed identity
 * `AZURE_CLIENT_ID` (or the Azure CLI when `COSMOS_AUTH=azure-cli`); with
 * neither, or a malformed setting, every call answers `not_configured`.
 */
export function createOriginalStore(
  env: Readonly<Record<string, string | undefined>>,
): OriginalStore {
  const value = (name: string): string | undefined => {
    const text = env[name]?.trim();
    return text === undefined || text === "" ? undefined : text;
  };
  try {
    const connection = value("PHOTOS_BLOB_CONNECTION");
    if (connection !== undefined) {
      return createBlobOriginalStoreFromConnection(connection);
    }
    const endpoint = value("PHOTOS_BLOB_ENDPOINT");
    if (endpoint === undefined) return notConfiguredOriginalStore;
    new URL(endpoint);
    const cli = value("COSMOS_AUTH") === "azure-cli";
    const clientId = cli ? undefined : value("AZURE_CLIENT_ID");
    if (!cli && clientId === undefined) return notConfiguredOriginalStore;
    return createBlobOriginalStoreFromEndpoint(endpoint, clientId);
  } catch {
    // A malformed setting is a setting problem; the SDK's message is dropped.
    return notConfiguredOriginalStore;
  }
}
