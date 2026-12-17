import {
  isOriginalBlobName,
  originalDone,
  originalFailed,
  type OriginalResult,
} from "../photos/original-store.js";

// The delivery store (F-20 AC-002, AC-009, AC-010, AC-017, AC-020): read links
// for one original or the zip, a stream of an original for the zip job, and
// the zip written under a temporary name and renamed when complete. An error
// carries a code only, never a file name, a storage address or the SDK message
// (decision 47 D10).

export const DELIVERIES_CONTAINER = "deliveries";
/** A download link lives at most 15 minutes (AC-002, AC-020). */
export const DOWNLOAD_LINK_MINUTES = 15;
/** The link starts a little before `now` so a clock difference never blocks it. */
export const DOWNLOAD_LINK_SKEW_MINUTES = 1;

export type DeliveryResult<T> = OriginalResult<T>;

export interface DeliveryStore {
  /**
   * A read-only link for the one original, valid for `DOWNLOAD_LINK_MINUTES`,
   * with the attachment disposition and `downloadName`. `not_found` for a
   * missing blob: no link is issued then (AC-009).
   */
  originalReadLink(
    originalBlobName: string,
    downloadName: string,
    now: Date,
  ): Promise<DeliveryResult<string>>;
  /** The same kind of link for the finished zip of a booking. */
  zipReadLink(
    zipBlobName: string,
    downloadName: string,
    now: Date,
  ): Promise<DeliveryResult<string>>;
  /** The bytes of one original, read in pieces for the zip job. */
  openOriginalStream(
    originalBlobName: string,
  ): Promise<DeliveryResult<AsyncIterable<Uint8Array>>>;
  /**
   * Writes the zip under a temporary name and gives it its final name only when
   * the source ended without error; a failed source leaves no zip and a rerun
   * replaces what an earlier run left (AC-017). Gives the size in bytes.
   */
  writeZip(
    zipBlobName: string,
    source: AsyncIterable<Uint8Array>,
  ): Promise<DeliveryResult<{ readonly size: number }>>;
  /**
   * Removes the zip and any unfinished temporary zip of a booking (F-21
   * AC-033); a zip that is already gone is not an error.
   */
  deleteZip(zipBlobName: string): Promise<DeliveryResult<void>>;
}

// `<booking id>.zip`; anything else could reach another blob.
const SAFE_ZIP_NAME = /^[A-Za-z0-9_-]+\.zip$/;
export const isZipBlobName = (name: string): boolean =>
  SAFE_ZIP_NAME.test(name);

/** The name of the zip blob, from the booking id only. */
export function zipBlobName(bookingId: string): string {
  if (!/^[A-Za-z0-9_-]+$/.test(bookingId)) throw new Error("invalid_input");
  return `${bookingId}.zip`;
}

/** The temporary name the zip is written under before it is complete. */
export const zipTempName = (zipName: string): string => `${zipName}.tmp`;

export function downloadLinkWindow(now: Date): {
  startsOn: Date;
  expiresOn: Date;
} {
  return {
    startsOn: new Date(now.getTime() - DOWNLOAD_LINK_SKEW_MINUTES * 60_000),
    expiresOn: new Date(now.getTime() + DOWNLOAD_LINK_MINUTES * 60_000),
  };
}

// encodeURIComponent leaves ' ( ) * unescaped; RFC 5987 does not allow them.
const encodeRfc5987 = (text: string): string =>
  encodeURIComponent(text).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );

/**
 * The `Content-Disposition` value: attachment with a plain fallback name and
 * the exact name in the RFC 5987 form. Path parts, quotes and control
 * characters never reach the header.
 */
export function attachmentDisposition(downloadName: string): string {
  const base = downloadName.split(/[\\/]/).pop() ?? "";
  // eslint-disable-next-line no-control-regex -- control characters must not reach a header
  const clean = base.replace(/[\u0000-\u001f\u007f"]/g, "").trim();
  const name = clean === "" ? "download" : clean;
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/[%;\\]/g, "_");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeRfc5987(name)}`;
}

export const isDownloadableOriginal = isOriginalBlobName;

/** The store answering `not_configured`, used when no storage is set. */
export const notConfiguredDeliveryStore: DeliveryStore = {
  originalReadLink: async () => originalFailed("not_configured"),
  zipReadLink: async () => originalFailed("not_configured"),
  openOriginalStream: async () => originalFailed("not_configured"),
  writeZip: async () => originalFailed("not_configured"),
  deleteZip: async () => originalFailed("not_configured"),
};

export { originalDone as deliveryDone, originalFailed as deliveryFailed };
