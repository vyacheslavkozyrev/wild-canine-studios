import {
  buildClientRelease,
  buildSignatureRequests,
  type BookingDocument,
  type SessionRequest,
  type SignatureRequestDocument,
} from "@wcs/core";
import type { Repositories } from "../repositories/types.js";
import type { ReleaseCopyQueue } from "../release/queue.js";
import { newSigningToken } from "../release/token.js";

// The release records stored with a requested booking (F-15 AC-011, AC-014,
// AC-024, AC-039). Nothing here logs: the records carry client data and the
// tokens are secrets.

/** A signing link to send: the stored request and its secret token. */
export interface AdultSigningLink {
  readonly request: SignatureRequestDocument;
  /** Only for the link in the email; never stored, never logged. */
  readonly token: string;
}

export type StoredReleaseResult =
  | { readonly ok: true; readonly adults: readonly AdultSigningLink[] }
  | { readonly ok: false };

/**
 * Stores the client's release and one pending signature request per adult for
 * a stored booking, then puts the copy message on the queue. A failed write
 * deletes what this call stored and answers `ok: false`. A queue that is not
 * configured or fails never fails the request: the copy stays pending.
 */
export async function storeReleaseRecords(
  request: SessionRequest,
  booking: BookingDocument,
  repositories: Repositories,
  queue: ReleaseCopyQueue,
  now: Date,
  newId: () => string,
): Promise<StoredReleaseResult> {
  const storedRequests: string[] = [];
  let releaseId: string | undefined;
  try {
    const texts = {
      rulesTextVersion: request.rulesTextVersion,
      releaseTextVersion: request.release.releaseTextVersion,
    };
    const release = buildClientRelease(request, booking, texts, now, newId());
    const tokens = booking.otherAdults.map(() => newSigningToken());
    const built = buildSignatureRequests(
      booking,
      tokens.map(({ hash }) => hash),
      booking.otherAdults.map(() => newId()),
      now,
    );
    if (!built.ok) return { ok: false };

    releaseId = release.id;
    const savedRelease = await repositories.releases.put(release);
    if (!savedRelease.ok) throw new Error("release not stored");

    const adults: AdultSigningLink[] = [];
    for (const [index, signing] of built.value.entries()) {
      storedRequests.push(signing.id);
      const saved = await repositories.signatureRequests.put(signing);
      if (!saved.ok) throw new Error("request not stored");
      adults.push({ request: signing, token: tokens[index]?.token ?? "" });
    }

    try {
      await queue.enqueue(release.id);
    } catch {
      // The copy stays pending; the stored release is the record.
    }
    return { ok: true, adults };
  } catch {
    // Each delete is tried even when an earlier one failed.
    for (const id of storedRequests) {
      await ignoring(() => repositories.signatureRequests.delete(id));
    }
    if (releaseId !== undefined) {
      const id = releaseId;
      await ignoring(() => repositories.releases.delete(id));
    }
    return { ok: false };
  }
}

async function ignoring(action: () => Promise<unknown>): Promise<void> {
  try {
    await action();
  } catch {
    // A record that cannot be removed stays behind its deleted booking.
  }
}
