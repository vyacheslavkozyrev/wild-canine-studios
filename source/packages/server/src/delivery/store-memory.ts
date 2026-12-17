import {
  attachmentDisposition,
  deliveryDone,
  deliveryFailed,
  downloadLinkWindow,
  isDownloadableOriginal,
  isZipBlobName,
  zipTempName,
  type DeliveryStore,
} from "./store.js";

export interface MemoryDeliveryStore extends DeliveryStore {
  /** Test helper: stores an original as the upload would. */
  putOriginal(blobName: string, bytes: Uint8Array): void;
  /** Test helper: the finished zip, or undefined. */
  zip(zipName: string): Uint8Array | undefined;
  /** Test helper: the names of every zip blob, temporary ones included. */
  zipNames(): string[];
  /** Test helper: leaves an unfinished temporary zip, as a crash would. */
  putUnfinishedZip(zipName: string, bytes: Uint8Array): void;
}

/** The delivery store in memory, for tests. */
export function createMemoryDeliveryStore(): MemoryDeliveryStore {
  const originals = new Map<string, Uint8Array>();
  const zips = new Map<string, Uint8Array>();
  const link = (
    container: string,
    blobName: string,
    downloadName: string,
    now: Date,
  ): string => {
    const { expiresOn } = downloadLinkWindow(now);
    const query = new URLSearchParams({
      permissions: "r",
      expires: expiresOn.toISOString(),
      disposition: attachmentDisposition(downloadName),
    });
    return `memory://${container}/${blobName}?${query.toString()}`;
  };
  return {
    putOriginal: (blobName, bytes) =>
      void originals.set(blobName, Uint8Array.from(bytes)),
    zip: (zipName) => zips.get(zipName),
    zipNames: () => [...zips.keys()],
    putUnfinishedZip: (zipName, bytes) =>
      void zips.set(zipTempName(zipName), Uint8Array.from(bytes)),
    async originalReadLink(blobName, downloadName, now) {
      if (!isDownloadableOriginal(blobName) || !originals.has(blobName)) {
        return deliveryFailed("not_found");
      }
      return deliveryDone(link("originals", blobName, downloadName, now));
    },
    async zipReadLink(zipName, downloadName, now) {
      if (!isZipBlobName(zipName) || !zips.has(zipName)) {
        return deliveryFailed("not_found");
      }
      return deliveryDone(link("deliveries", zipName, downloadName, now));
    },
    async openOriginalStream(blobName) {
      const bytes = isDownloadableOriginal(blobName)
        ? originals.get(blobName)
        : undefined;
      if (bytes === undefined) return deliveryFailed("not_found");
      const copy = Uint8Array.from(bytes);
      return deliveryDone(
        (async function* () {
          yield copy;
        })(),
      );
    },
    async deleteZip(zipName) {
      if (!isZipBlobName(zipName)) return deliveryFailed("not_found");
      zips.delete(zipName);
      zips.delete(zipTempName(zipName));
      return deliveryDone(undefined);
    },
    async writeZip(zipName, source) {
      if (!isZipBlobName(zipName)) return deliveryFailed("unavailable");
      const temp = zipTempName(zipName);
      const chunks: Uint8Array[] = [];
      try {
        for await (const chunk of source) chunks.push(Uint8Array.from(chunk));
      } catch {
        zips.delete(temp);
        return deliveryFailed("unavailable");
      }
      const size = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
      const bytes = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
      }
      zips.set(zipName, bytes);
      zips.delete(temp);
      return deliveryDone({ size });
    },
  };
}
