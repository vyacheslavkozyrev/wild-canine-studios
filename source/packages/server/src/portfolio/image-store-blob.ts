import { BlobServiceClient } from "@azure/storage-blob";
import { AzureCliCredential, ManagedIdentityCredential } from "@azure/identity";
import {
  failed,
  IMAGE_KINDS,
  stored,
  type ImageKey,
  type ImageKind,
  type PortfolioImageStore,
} from "./image-store.js";

// The Blob Storage image store (F-10 AC-007, AC-037): the `portfolio` container,
// blob names `<id>/<version>/web.jpg` and `thumb.jpg`. An error carries only a
// code, never the storage address or the SDK's message.

export const PORTFOLIO_CONTAINER = "portfolio";

/** The part of a blob client the store uses; tests pass a fake. */
export interface PortfolioBlobClient {
  upload(data: Uint8Array): Promise<unknown>;
  download(): Promise<Uint8Array>;
  deleteIfExists(): Promise<unknown>;
}

export interface PortfolioContainer {
  blob(name: string): PortfolioBlobClient;
}

const blobName = (key: ImageKey, kind: ImageKind): string =>
  `${key.id}/${key.version}/${kind}.jpg`;

function isMissing(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "statusCode" in error &&
    error.statusCode === 404
  );
}

export function createBlobImageStore(
  container: PortfolioContainer,
): PortfolioImageStore {
  return {
    async save(key, files) {
      try {
        for (const kind of IMAGE_KINDS) {
          await container.blob(blobName(key, kind)).upload(files[kind]);
        }
        return stored(undefined);
      } catch {
        return failed("unavailable");
      }
    },
    async read(key, kind) {
      try {
        return stored(await container.blob(blobName(key, kind)).download());
      } catch (error) {
        return failed(isMissing(error) ? "not_found" : "unavailable");
      }
    },
    async delete(key) {
      try {
        for (const kind of IMAGE_KINDS) {
          await container.blob(blobName(key, kind)).deleteIfExists();
        }
        return stored(undefined);
      } catch {
        return failed("unavailable");
      }
    },
  };
}

/**
 * Connects to the account at `endpoint` with the web app's managed identity
 * (`clientId`), or, when `clientId` is undefined, with the Azure CLI sign-in
 * (the seed run from a laptop, `COSMOS_AUTH=azure-cli`).
 */
export function createBlobImageStoreFromEndpoint(
  endpoint: string,
  clientId: string | undefined,
): PortfolioImageStore {
  const service = new BlobServiceClient(
    endpoint,
    clientId === undefined
      ? new AzureCliCredential()
      : new ManagedIdentityCredential({ clientId }),
  );
  const client = service.getContainerClient(PORTFOLIO_CONTAINER);
  return createBlobImageStore({
    blob(name) {
      const block = client.getBlockBlobClient(name);
      return {
        upload: (data) =>
          block.uploadData(data, {
            blobHTTPHeaders: { blobContentType: "image/jpeg" },
          }),
        download: async () => new Uint8Array(await block.downloadToBuffer()),
        deleteIfExists: () => block.deleteIfExists(),
      };
    },
  });
}
