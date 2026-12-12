// The store of originals (F-17 AC-007, AC-013, AC-027, AC-047): the private
// `originals` container. `web` gives the browser only a write-only link for one
// blob; reading and deleting are server code. An error carries only a code,
// never the storage address or the SDK's message.

export const ORIGINALS_CONTAINER = "originals";
/** The upload link lives at most one hour (AC-007). */
export const UPLOAD_LINK_MINUTES = 60;
/** The link starts a little before `now` so a clock difference never blocks it. */
export const UPLOAD_LINK_SKEW_MINUTES = 1;

export type OriginalError = "not_found" | "unavailable" | "not_configured";

export type OriginalResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: OriginalError };

export interface OriginalStore {
  /** A write-only link for the one blob, valid for `UPLOAD_LINK_MINUTES`. */
  issueUploadUrl(blobName: string, now: Date): Promise<OriginalResult<string>>;
  /** Whether the blob exists, and its size in bytes. */
  stat(blobName: string): Promise<OriginalResult<{ readonly size: number }>>;
  read(blobName: string): Promise<OriginalResult<Uint8Array>>;
  /** Removes the blob; a blob that is already gone is not an error. */
  delete(blobName: string): Promise<OriginalResult<void>>;
}

export const originalDone = <T>(value: T): OriginalResult<T> => ({
  ok: true,
  value,
});
export const originalFailed = (
  error: OriginalError,
): OriginalResult<never> => ({
  ok: false,
  error,
});

// `<booking id>/<photo id>` from core's `originalBlobName`; anything else could
// reach another blob.
const SAFE_NAME = /^[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+$/;
export const isOriginalBlobName = (name: string): boolean =>
  SAFE_NAME.test(name);

export function uploadLinkWindow(now: Date): {
  startsOn: Date;
  expiresOn: Date;
} {
  return {
    startsOn: new Date(now.getTime() - UPLOAD_LINK_SKEW_MINUTES * 60_000),
    expiresOn: new Date(now.getTime() + UPLOAD_LINK_MINUTES * 60_000),
  };
}

/** The store answering `not_configured`, used when no storage is set. */
export const notConfiguredOriginalStore: OriginalStore = {
  issueUploadUrl: async () => originalFailed("not_configured"),
  stat: async () => originalFailed("not_configured"),
  read: async () => originalFailed("not_configured"),
  delete: async () => originalFailed("not_configured"),
};

export interface MemoryOriginalStore extends OriginalStore {
  /** Test helper: what the browser's upload through the link would store. */
  put(blobName: string, bytes: Uint8Array): void;
}

/** The store in memory, for tests. */
export function createMemoryOriginalStore(): MemoryOriginalStore {
  const files = new Map<string, Uint8Array>();
  return {
    put(blobName, bytes) {
      files.set(blobName, Uint8Array.from(bytes));
    },
    async issueUploadUrl(blobName, now) {
      if (!isOriginalBlobName(blobName)) return originalFailed("unavailable");
      const { expiresOn } = uploadLinkWindow(now);
      return originalDone(
        `memory://${ORIGINALS_CONTAINER}/${blobName}?permissions=w&expires=${expiresOn.toISOString()}`,
      );
    },
    async stat(blobName) {
      const bytes = files.get(blobName);
      return bytes === undefined
        ? originalFailed("not_found")
        : originalDone({ size: bytes.byteLength });
    },
    async read(blobName) {
      const bytes = files.get(blobName);
      return bytes === undefined
        ? originalFailed("not_found")
        : originalDone(Uint8Array.from(bytes));
    },
    async delete(blobName) {
      files.delete(blobName);
      return originalDone(undefined);
    },
  };
}
