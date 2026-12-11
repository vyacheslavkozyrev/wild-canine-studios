// The store of a photo's two files (F-10 AC-007, decision 33): the web size
// and the thumbnail, found by the photo id and the image version. Three
// implementations: memory (tests), a folder (local runs) and Azure Blob
// Storage. An error carries only a code, never a path or an address.

export type ImageKind = "web" | "thumb";

export const IMAGE_KINDS: readonly ImageKind[] = ["web", "thumb"];

/** Which photo files: the photo id and the version of its image. */
export interface ImageKey {
  readonly id: string;
  readonly version: string;
}

export interface ImageFiles {
  readonly web: Uint8Array;
  readonly thumb: Uint8Array;
}

export type ImageStoreError = {
  readonly code: "not_found" | "unavailable";
};

export type ImageStoreResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: ImageStoreError };

export interface PortfolioImageStore {
  /** Saves both files of a photo version, replacing any that exist. */
  save(key: ImageKey, files: ImageFiles): Promise<ImageStoreResult<void>>;
  /** Reads one file; a file that is not there is `not_found`. */
  read(key: ImageKey, kind: ImageKind): Promise<ImageStoreResult<Uint8Array>>;
  /** Deletes both files of a photo version; files already gone are not an error. */
  delete(key: ImageKey): Promise<ImageStoreResult<void>>;
}

export const stored = <T>(value: T): ImageStoreResult<T> => ({
  ok: true,
  value,
});

export const failed = (
  code: ImageStoreError["code"],
): ImageStoreResult<never> => ({
  ok: false,
  error: { code },
});

/** An in-memory store for tests. */
export function createMemoryImageStore(): PortfolioImageStore {
  const files = new Map<string, Uint8Array>();
  const name = (key: ImageKey, kind: ImageKind): string =>
    `${key.id}/${key.version}/${kind}`;
  return {
    async save(key, value) {
      for (const kind of IMAGE_KINDS) {
        files.set(name(key, kind), Uint8Array.from(value[kind]));
      }
      return stored(undefined);
    },
    async read(key, kind) {
      const bytes = files.get(name(key, kind));
      return bytes === undefined
        ? failed("not_found")
        : stored(Uint8Array.from(bytes));
    },
    async delete(key) {
      for (const kind of IMAGE_KINDS) files.delete(name(key, kind));
      return stored(undefined);
    },
  };
}

/**
 * Builds the image store from the environment: the Blob store when
 * `PORTFOLIO_BLOB_ENDPOINT` is set, the folder store when
 * `PORTFOLIO_IMAGE_DIR` is set, otherwise an error naming the variables.
 */
export async function createPortfolioImageStore(
  env: Readonly<Record<string, string | undefined>>,
): Promise<PortfolioImageStore> {
  const value = (name: string): string | undefined => {
    const text = env[name]?.trim();
    return text === undefined || text === "" ? undefined : text;
  };
  if (value("PORTFOLIO_BLOB_ENDPOINT") !== undefined) {
    // The same opt-in as the Cosmos DB sign-in: a laptop seeds with the Azure
    // CLI account; the app in Azure uses its managed identity.
    const cli = value("COSMOS_AUTH") === "azure-cli";
    const clientId = cli ? undefined : value("AZURE_CLIENT_ID");
    if (!cli && clientId === undefined) {
      throw new Error("AZURE_CLIENT_ID is not set");
    }
    const endpoint = value("PORTFOLIO_BLOB_ENDPOINT") as string;
    try {
      new URL(endpoint);
    } catch {
      throw new Error("PORTFOLIO_BLOB_ENDPOINT is not a URL");
    }
    const { createBlobImageStoreFromEndpoint } =
      await import("./image-store-blob.js");
    return createBlobImageStoreFromEndpoint(endpoint, clientId);
  }
  const dir = value("PORTFOLIO_IMAGE_DIR");
  if (dir !== undefined) {
    const { createFolderImageStore } = await import("./image-store-folder.js");
    return createFolderImageStore(dir);
  }
  throw new Error("PORTFOLIO_IMAGE_DIR or PORTFOLIO_BLOB_ENDPOINT is not set");
}
