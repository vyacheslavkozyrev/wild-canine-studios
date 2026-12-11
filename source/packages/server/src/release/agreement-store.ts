import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  BlobSASPermissions,
  BlobServiceClient,
  generateBlobSASQueryParameters,
} from "@azure/storage-blob";
import { AzureCliCredential, ManagedIdentityCredential } from "@azure/identity";

// The store of signed copies (F-15 AC-025, AC-032): the private `agreements`
// container, one PDF per release under the release's blob name. A put with the
// same name overwrites. The admin gets a short-lived link; the container is
// never public. An error carries only a code, never the storage address or the
// SDK's message.

export const AGREEMENTS_CONTAINER = "agreements";
export const AGREEMENT_LINK_MINUTES = 5;
/** The link starts a little before `now` so a clock difference never blocks it. */
export const AGREEMENT_LINK_SKEW_MINUTES = 1;
/** The route the admin area serves a local copy from; the name is appended. */
export const LOCAL_AGREEMENT_ROUTE = "/api/admin/agreements/";

export type AgreementError = "not_found" | "unavailable";

export type AgreementResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: AgreementError };

export interface AgreementStore {
  put(blobName: string, bytes: Uint8Array): Promise<AgreementResult<void>>;
  get(blobName: string): Promise<AgreementResult<Uint8Array>>;
  /** A link that opens the PDF for `AGREEMENT_LINK_MINUTES` after `now`. */
  downloadUrl(blobName: string, now: Date): Promise<AgreementResult<string>>;
}

const done = <T>(value: T): AgreementResult<T> => ({ ok: true, value });
const fail = (error: AgreementError): AgreementResult<never> => ({
  ok: false,
  error,
});

// The release ids are generated names; anything that could leave the folder or
// the container is a copy that is not there.
const SAFE_NAME = /^[A-Za-z0-9_-]+\.pdf$/;

function isMissing(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  return (
    ("code" in error && error.code === "ENOENT") ||
    ("statusCode" in error && error.statusCode === 404)
  );
}

export function agreementLinkExpiry(now: Date): Date {
  return new Date(now.getTime() + AGREEMENT_LINK_MINUTES * 60_000);
}

/** The store in memory, for tests. */
export function createMemoryAgreementStore(): AgreementStore {
  const files = new Map<string, Uint8Array>();
  return {
    async put(blobName, bytes) {
      if (!SAFE_NAME.test(blobName)) return fail("unavailable");
      files.set(blobName, Uint8Array.from(bytes));
      return done(undefined);
    },
    async get(blobName) {
      const bytes = files.get(blobName);
      return bytes === undefined
        ? fail("not_found")
        : done(Uint8Array.from(bytes));
    },
    async downloadUrl(blobName) {
      return files.has(blobName)
        ? done(`memory://${AGREEMENTS_CONTAINER}/${blobName}`)
        : fail("not_found");
    },
  };
}

/** The store in a local folder (`AGREEMENTS_DIR`); the link is a route path. */
export function createFolderAgreementStore(dir: string): AgreementStore {
  const store: AgreementStore = {
    async put(blobName, bytes) {
      if (!SAFE_NAME.test(blobName)) return fail("unavailable");
      try {
        const target = join(dir, blobName);
        await mkdir(dirname(target), { recursive: true });
        await writeFile(target, bytes);
        return done(undefined);
      } catch {
        return fail("unavailable");
      }
    },
    async get(blobName) {
      if (!SAFE_NAME.test(blobName)) return fail("not_found");
      try {
        return done(new Uint8Array(await readFile(join(dir, blobName))));
      } catch (error) {
        return fail(isMissing(error) ? "not_found" : "unavailable");
      }
    },
    async downloadUrl(blobName) {
      const found = await store.get(blobName);
      return found.ok ? done(`${LOCAL_AGREEMENT_ROUTE}${blobName}`) : found;
    },
  };
  return store;
}

/** What the Blob store needs from the container; tests pass a fake. */
export interface AgreementContainer {
  upload(blobName: string, bytes: Uint8Array): Promise<unknown>;
  download(blobName: string): Promise<Uint8Array>;
  exists(blobName: string): Promise<boolean>;
  readUrl(blobName: string, startsOn: Date, expiresOn: Date): Promise<string>;
}

export function createBlobAgreementStore(
  container: AgreementContainer,
): AgreementStore {
  return {
    async put(blobName, bytes) {
      if (!SAFE_NAME.test(blobName)) return fail("unavailable");
      try {
        await container.upload(blobName, bytes);
        return done(undefined);
      } catch {
        return fail("unavailable");
      }
    },
    async get(blobName) {
      if (!SAFE_NAME.test(blobName)) return fail("not_found");
      try {
        return done(await container.download(blobName));
      } catch (error) {
        return fail(isMissing(error) ? "not_found" : "unavailable");
      }
    },
    async downloadUrl(blobName, now) {
      if (!SAFE_NAME.test(blobName)) return fail("not_found");
      try {
        if (!(await container.exists(blobName))) return fail("not_found");
        const startsOn = new Date(
          now.getTime() - AGREEMENT_LINK_SKEW_MINUTES * 60_000,
        );
        return done(
          await container.readUrl(blobName, startsOn, agreementLinkExpiry(now)),
        );
      } catch {
        return fail("unavailable");
      }
    },
  };
}

/**
 * Connects to the account at `endpoint` with the managed identity (`clientId`)
 * or, when `clientId` is undefined, the Azure CLI sign-in. The link is a
 * read-only user-delegation SAS on one blob.
 */
export function createBlobAgreementStoreFromEndpoint(
  endpoint: string,
  clientId: string | undefined,
): AgreementStore {
  const service = new BlobServiceClient(
    endpoint,
    clientId === undefined
      ? new AzureCliCredential()
      : new ManagedIdentityCredential({ clientId }),
  );
  const client = service.getContainerClient(AGREEMENTS_CONTAINER);
  return createBlobAgreementStore({
    upload: (blobName, bytes) =>
      client.getBlockBlobClient(blobName).uploadData(bytes, {
        blobHTTPHeaders: { blobContentType: "application/pdf" },
      }),
    download: async (blobName) =>
      new Uint8Array(
        await client.getBlockBlobClient(blobName).downloadToBuffer(),
      ),
    exists: (blobName) => client.getBlockBlobClient(blobName).exists(),
    async readUrl(blobName, startsOn, expiresOn) {
      const key = await service.getUserDelegationKey(startsOn, expiresOn);
      const block = client.getBlockBlobClient(blobName);
      const sas = generateBlobSASQueryParameters(
        {
          containerName: AGREEMENTS_CONTAINER,
          blobName,
          permissions: BlobSASPermissions.parse("r"),
          startsOn,
          expiresOn,
          contentType: "application/pdf",
        },
        key,
        service.accountName,
      ).toString();
      return `${block.url}?${sas}`;
    },
  });
}

/**
 * Builds the store from the environment: the Blob store when
 * `AGREEMENTS_BLOB_ENDPOINT` is set, the folder store when `AGREEMENTS_DIR` is
 * set, otherwise an error naming the variables.
 */
export function createAgreementStore(
  env: Readonly<Record<string, string | undefined>>,
): AgreementStore {
  const value = (name: string): string | undefined => {
    const text = env[name]?.trim();
    return text === undefined || text === "" ? undefined : text;
  };
  const endpoint = value("AGREEMENTS_BLOB_ENDPOINT");
  if (endpoint !== undefined) {
    const cli = value("COSMOS_AUTH") === "azure-cli";
    const clientId = cli ? undefined : value("AZURE_CLIENT_ID");
    if (!cli && clientId === undefined) {
      throw new Error("AZURE_CLIENT_ID is not set");
    }
    try {
      new URL(endpoint);
    } catch {
      throw new Error("AGREEMENTS_BLOB_ENDPOINT is not a URL");
    }
    return createBlobAgreementStoreFromEndpoint(endpoint, clientId);
  }
  const dir = value("AGREEMENTS_DIR");
  if (dir !== undefined) return createFolderAgreementStore(dir);
  throw new Error("AGREEMENTS_DIR or AGREEMENTS_BLOB_ENDPOINT is not set");
}
