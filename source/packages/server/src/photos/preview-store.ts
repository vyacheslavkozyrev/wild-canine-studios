import {
  BlobSASPermissions,
  BlobServiceClient,
  generateBlobSASQueryParameters,
  StorageSharedKeyCredential,
} from "@azure/storage-blob";
import { AzureCliCredential, ManagedIdentityCredential } from "@azure/identity";
import {
  originalDone,
  originalFailed,
  type OriginalResult,
} from "./original-store.js";

// The store of watermarked previews (F-17 AC-027, AC-031, AC-047): the private
// `previews` container. Only the preview job writes; the admin page gets a
// read link of at most five minutes, issued for a signed-in admin only (the
// caller checks that). No link is issued for a public or client page. Errors
// carry a code, never the storage address or the SDK's message.

export const PREVIEWS_CONTAINER = "previews";
/** The admin read link lives at most five minutes (AC-031). */
export const PREVIEW_LINK_MINUTES = 5;
const SKEW_MINUTES = 1;

export type PreviewResult<T> = OriginalResult<T>;

export interface PreviewStore {
  put(blobName: string, bytes: Uint8Array): Promise<PreviewResult<void>>;
  get(blobName: string): Promise<PreviewResult<Uint8Array>>;
  /** Removes the blob; a blob that is already gone is not an error. */
  delete(blobName: string): Promise<PreviewResult<void>>;
  /** A read-only link for the one blob, valid for `PREVIEW_LINK_MINUTES`. */
  issueReadUrl(blobName: string, now: Date): Promise<PreviewResult<string>>;
}

// `<booking id>/<photo id>.jpg` from core's `previewBlobName`.
const SAFE_NAME = /^[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\.jpg$/;
export const isPreviewBlobName = (name: string): boolean =>
  SAFE_NAME.test(name);

function readLinkWindow(now: Date): { startsOn: Date; expiresOn: Date } {
  return {
    startsOn: new Date(now.getTime() - SKEW_MINUTES * 60_000),
    expiresOn: new Date(now.getTime() + PREVIEW_LINK_MINUTES * 60_000),
  };
}

export const notConfiguredPreviewStore: PreviewStore = {
  put: async () => originalFailed("not_configured"),
  get: async () => originalFailed("not_configured"),
  delete: async () => originalFailed("not_configured"),
  issueReadUrl: async () => originalFailed("not_configured"),
};

export interface MemoryPreviewStore extends PreviewStore {
  /** Test helper: the names stored now. */
  names(): string[];
}

export function createMemoryPreviewStore(): MemoryPreviewStore {
  const files = new Map<string, Uint8Array>();
  return {
    names: () => [...files.keys()],
    async put(blobName, bytes) {
      if (!isPreviewBlobName(blobName)) return originalFailed("unavailable");
      files.set(blobName, Uint8Array.from(bytes));
      return originalDone(undefined);
    },
    async get(blobName) {
      const bytes = files.get(blobName);
      return bytes === undefined
        ? originalFailed("not_found")
        : originalDone(Uint8Array.from(bytes));
    },
    async delete(blobName) {
      files.delete(blobName);
      return originalDone(undefined);
    },
    async issueReadUrl(blobName, now) {
      if (!files.has(blobName)) return originalFailed("not_found");
      const { expiresOn } = readLinkWindow(now);
      return originalDone(
        `memory://${PREVIEWS_CONTAINER}/${blobName}?permissions=r&expires=${expiresOn.toISOString()}`,
      );
    },
  };
}

/** What the store needs from the container; tests pass a fake. */
export interface PreviewContainer {
  upload(blobName: string, bytes: Uint8Array): Promise<unknown>;
  download(blobName: string): Promise<Uint8Array>;
  deleteIfExists(blobName: string): Promise<unknown>;
  /** A read-only SAS link for one blob. */
  readUrl(blobName: string, startsOn: Date, expiresOn: Date): Promise<string>;
}

function isMissing(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "statusCode" in error &&
    error.statusCode === 404
  );
}

export function createBlobPreviewStore(
  container: PreviewContainer,
): PreviewStore {
  const guarded =
    <T>(
      notFound: "not_found" | "unavailable",
      run: (blobName: string) => Promise<T>,
    ) =>
    async (blobName: string): Promise<PreviewResult<T>> => {
      if (!isPreviewBlobName(blobName)) return originalFailed(notFound);
      try {
        return originalDone(await run(blobName));
      } catch (error) {
        return originalFailed(isMissing(error) ? "not_found" : "unavailable");
      }
    };
  return {
    put: (blobName, bytes) =>
      guarded("unavailable", async (name) => {
        await container.upload(name, bytes);
      })(blobName),
    get: guarded("not_found", (name) => container.download(name)),
    delete: guarded("not_found", async (name) => {
      await container.deleteIfExists(name);
    }),
    issueReadUrl: (blobName, now) => {
      const { startsOn, expiresOn } = readLinkWindow(now);
      return guarded("not_found", (name) =>
        container.readUrl(name, startsOn, expiresOn),
      )(blobName);
    },
  };
}

function containerOf(
  service: BlobServiceClient,
  sign: (blobName: string, startsOn: Date, expiresOn: Date) => Promise<string>,
): PreviewContainer {
  const client = service.getContainerClient(PREVIEWS_CONTAINER);
  return {
    upload: async (blobName, bytes) => {
      await client.createIfNotExists();
      return client.getBlockBlobClient(blobName).uploadData(bytes, {
        blobHTTPHeaders: { blobContentType: "image/jpeg" },
      });
    },
    download: async (blobName) =>
      new Uint8Array(
        await client.getBlockBlobClient(blobName).downloadToBuffer(),
      ),
    deleteIfExists: (blobName) =>
      client.getBlockBlobClient(blobName).deleteIfExists(),
    async readUrl(blobName, startsOn, expiresOn) {
      const sas = await sign(blobName, startsOn, expiresOn);
      return `${client.getBlockBlobClient(blobName).url}?${sas}`;
    },
  };
}

// Read only: no write, list or delete right, one blob.
const sasOptions = (blobName: string, startsOn: Date, expiresOn: Date) => ({
  containerName: PREVIEWS_CONTAINER,
  blobName,
  permissions: BlobSASPermissions.parse("r"),
  startsOn,
  expiresOn,
});

export function createBlobPreviewStoreFromEndpoint(
  endpoint: string,
  clientId: string | undefined,
): PreviewStore {
  const service = new BlobServiceClient(
    endpoint,
    clientId === undefined
      ? new AzureCliCredential()
      : new ManagedIdentityCredential({ clientId }),
  );
  return createBlobPreviewStore(
    containerOf(service, async (blobName, startsOn, expiresOn) => {
      const key = await service.getUserDelegationKey(startsOn, expiresOn);
      return generateBlobSASQueryParameters(
        sasOptions(blobName, startsOn, expiresOn),
        key,
        service.accountName,
      ).toString();
    }),
  );
}

export function createBlobPreviewStoreFromConnection(
  connection: string,
): PreviewStore {
  const service = BlobServiceClient.fromConnectionString(connection);
  const credential = service.credential;
  if (!(credential instanceof StorageSharedKeyCredential)) {
    throw new Error("PHOTOS_BLOB_CONNECTION has no account key");
  }
  return createBlobPreviewStore(
    containerOf(service, async (blobName, startsOn, expiresOn) =>
      generateBlobSASQueryParameters(
        sasOptions(blobName, startsOn, expiresOn),
        credential,
      ).toString(),
    ),
  );
}

/**
 * Builds the store from the environment, with the same settings as the
 * original store: `PHOTOS_BLOB_CONNECTION` (Azurite) wins, else
 * `PHOTOS_BLOB_ENDPOINT` with the managed identity; with neither, or a
 * malformed setting, every call answers `not_configured`.
 */
export function createPreviewStore(
  env: Readonly<Record<string, string | undefined>>,
): PreviewStore {
  const value = (name: string): string | undefined => {
    const text = env[name]?.trim();
    return text === undefined || text === "" ? undefined : text;
  };
  try {
    const connection = value("PHOTOS_BLOB_CONNECTION");
    if (connection !== undefined) {
      return createBlobPreviewStoreFromConnection(connection);
    }
    const endpoint = value("PHOTOS_BLOB_ENDPOINT");
    if (endpoint === undefined) return notConfiguredPreviewStore;
    new URL(endpoint);
    const cli = value("COSMOS_AUTH") === "azure-cli";
    const clientId = cli ? undefined : value("AZURE_CLIENT_ID");
    if (!cli && clientId === undefined) return notConfiguredPreviewStore;
    return createBlobPreviewStoreFromEndpoint(endpoint, clientId);
  } catch {
    // A malformed setting is a setting problem; the SDK's message is dropped.
    return notConfiguredPreviewStore;
  }
}
