import type {
  DocumentType,
  Found,
  RepositoryError,
  RepositoryResult,
} from "../repositories/types.js";

// The result of a read function, shared by the public and the admin read
// functions (F-07 AC-011, F-08 AC-040): the data or a typed error, never a
// throw. Not exported from the package entry beyond its two types.

/** Why a read failed: a repository error, or a document that is not there. */
export type ReadError =
  | RepositoryError
  | { readonly code: "not_found"; readonly documentType: DocumentType };

export type ReadResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: ReadError };

export const fail = (
  code: ReadError["code"],
  documentType: DocumentType,
): ReadResult<never> => ({ ok: false, error: { code, documentType } });

/** Runs a repository call, reporting a throw as `unavailable`. */
export async function guarded<T>(
  documentType: DocumentType,
  read: () => Promise<RepositoryResult<T>>,
): Promise<ReadResult<T>> {
  try {
    return await read();
  } catch {
    return fail("unavailable", documentType);
  }
}

/** A missing document becomes `not_found`. */
export async function required<T>(
  documentType: DocumentType,
  read: () => Promise<Found<T>>,
): Promise<ReadResult<T>> {
  const result = await guarded(documentType, read);
  if (!result.ok) return result;
  if (result.value === null) return fail("not_found", documentType);
  return { ok: true, value: result.value };
}
