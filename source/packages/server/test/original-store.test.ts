import { ContainerClient } from "@azure/storage-blob";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createMemoryOriginalStore,
  UPLOAD_LINK_MINUTES,
  type OriginalStore,
} from "../src/photos/original-store";
import {
  createBlobOriginalStore,
  createBlobOriginalStoreFromConnection,
  createOriginalStore,
  type OriginalContainer,
} from "../src/photos/original-store-blob";

const NOW = new Date("2026-12-12T10:00:00Z");
const NAME = "bk-1/ph-1";

describe("F-17 AC-007 the memory original store", () => {
  it("issues a write-only link that expires within one hour", async () => {
    const store = createMemoryOriginalStore();
    const issued = await store.issueUploadUrl(NAME, NOW);
    expect(issued.ok).toBe(true);
    if (!issued.ok) return;
    expect(issued.value).toContain("permissions=w");
    expect(issued.value).toContain("2026-12-12T11:00:00.000Z");
    expect(UPLOAD_LINK_MINUTES).toBeLessThanOrEqual(60);
  });

  it.each(["../x", "a/b/c", "bk-1", "bk 1/ph", "bk-1/ph.jpg", ""])(
    "F-17 AC-007 refuses the blob name %j",
    async (name) => {
      const store = createMemoryOriginalStore();
      expect(await store.issueUploadUrl(name, NOW)).toEqual({
        ok: false,
        error: "unavailable",
      });
    },
  );
});

function contract(
  make: () => { store: OriginalStore; put: (n: string, b: Uint8Array) => void },
) {
  it("F-17 AC-013 stat gives the size, and a missing blob is not_found", async () => {
    const { store, put } = make();
    expect(await store.stat(NAME)).toEqual({ ok: false, error: "not_found" });
    put(NAME, Uint8Array.from([1, 2, 3]));
    expect(await store.stat(NAME)).toEqual({ ok: true, value: { size: 3 } });
  });

  it("F-17 AC-013 read gives the bytes", async () => {
    const { store, put } = make();
    put(NAME, Uint8Array.from([9, 8]));
    expect(await store.read(NAME)).toEqual({
      ok: true,
      value: Uint8Array.from([9, 8]),
    });
    expect(await store.read("bk-1/none")).toEqual({
      ok: false,
      error: "not_found",
    });
  });

  it("F-17 AC-027 delete removes the blob and is repeatable", async () => {
    const { store, put } = make();
    put(NAME, Uint8Array.from([1]));
    expect(await store.delete(NAME)).toEqual({ ok: true, value: undefined });
    expect(await store.delete(NAME)).toEqual({ ok: true, value: undefined });
    expect((await store.stat(NAME)).ok).toBe(false);
  });
}

describe("F-17 the memory original store contract", () => {
  contract(() => {
    const store = createMemoryOriginalStore();
    return { store, put: (n, b) => store.put(n, b) };
  });
});

function fakeContainer() {
  const files = new Map<string, Uint8Array>();
  const calls: { blobName: string; startsOn: Date; expiresOn: Date }[] = [];
  const container: OriginalContainer = {
    async writeUrl(blobName, startsOn, expiresOn) {
      calls.push({ blobName, startsOn, expiresOn });
      return `https://storage.example/originals/${blobName}?sig=x`;
    },
    async size(blobName) {
      const bytes = files.get(blobName);
      if (bytes === undefined) throw { statusCode: 404 };
      return bytes.byteLength;
    },
    async download(blobName) {
      const bytes = files.get(blobName);
      if (bytes === undefined) throw { statusCode: 404 };
      return bytes;
    },
    async deleteIfExists(blobName) {
      files.delete(blobName);
    },
  };
  return { container, files, calls };
}

describe("F-17 the Blob original store", () => {
  contract(() => {
    const { container, files } = fakeContainer();
    return {
      store: createBlobOriginalStore(container),
      put: (n, b) => void files.set(n, b),
    };
  });

  it("F-17 AC-007 the link window is at most one hour for one blob", async () => {
    const { container, calls } = fakeContainer();
    const issued = await createBlobOriginalStore(container).issueUploadUrl(
      NAME,
      NOW,
    );
    expect(issued.ok).toBe(true);
    const call = calls[0];
    expect(call?.blobName).toBe(NAME);
    expect(call?.expiresOn.getTime()).toBe(NOW.getTime() + 3_600_000);
    expect(call?.startsOn.getTime()).toBeLessThan(NOW.getTime());
  });

  it("F-17 AC-047 creates the container before issuing a link when the container can (Azurite)", async () => {
    const { container } = fakeContainer();
    const order: string[] = [];
    const store = createBlobOriginalStore({
      ...container,
      ensure: async () => void order.push("ensure"),
      writeUrl: async () => {
        order.push("write");
        return "https://x/y";
      },
    });
    expect((await store.issueUploadUrl(NAME, NOW)).ok).toBe(true);
    expect(order).toEqual(["ensure", "write"]);
  });

  it("F-17 AC-047 a container that cannot be created is unavailable", async () => {
    const { container } = fakeContainer();
    const store = createBlobOriginalStore({
      ...container,
      ensure: async () => {
        throw new Error("down");
      },
    });
    expect(await store.issueUploadUrl(NAME, NOW)).toEqual({
      ok: false,
      error: "unavailable",
    });
  });

  it("F-17 AC-007 a name that is not booking/photo ids reaches no blob", async () => {
    const { container, calls } = fakeContainer();
    const store = createBlobOriginalStore(container);
    expect((await store.issueUploadUrl("../other/x", NOW)).ok).toBe(false);
    expect((await store.read("a/b/c")).ok).toBe(false);
    expect(calls).toHaveLength(0);
  });

  it("F-17 AC-027 a storage failure is unavailable without the SDK message", async () => {
    const { container } = fakeContainer();
    const store = createBlobOriginalStore({
      ...container,
      size: async () => {
        throw new Error("https://secret.blob.core.windows.net broke");
      },
    });
    expect(await store.stat(NAME)).toEqual({ ok: false, error: "unavailable" });
  });
});

describe("F-17 AC-007 the Azurite link", () => {
  // The well-known Azurite development account and key.
  const AZURITE =
    "DefaultEndpointsProtocol=http;AccountName=devstoreaccount1;AccountKey=Eby8vdM02xNOcqFlqUwJPLlmEtlCDXJ1OUzFT50uSRZ6IFsuFq2UVErCz4I6tq/K1SZFPTOtr/KBHBeksoGMGw==;BlobEndpoint=http://127.0.0.1:10000/devstoreaccount1;";

  afterEach(() => vi.restoreAllMocks());

  it("signs write-only permission for one blob, expiring in an hour", async () => {
    // The link is signed offline; only creating the container reaches the
    // network, so it is faked (no Azurite is needed, as on the CI runner).
    vi.spyOn(ContainerClient.prototype, "createIfNotExists").mockResolvedValue(
      {} as Awaited<ReturnType<ContainerClient["createIfNotExists"]>>,
    );
    const store = createBlobOriginalStoreFromConnection(AZURITE);
    const issued = await store.issueUploadUrl(NAME, NOW);
    expect(issued.ok).toBe(true);
    if (!issued.ok) return;
    const url = new URL(issued.value);
    expect(url.pathname).toBe("/devstoreaccount1/originals/bk-1/ph-1");
    expect(url.searchParams.get("sp")).toBe("w");
    expect(url.searchParams.get("se")).toBe("2026-12-12T11:00:00Z");
    expect(url.searchParams.get("sr")).toBe("b");
  });
});

describe("F-17 AC-047 the store from the environment", () => {
  it("answers not_configured without a setting, or with a bad one", async () => {
    for (const env of [
      {},
      { PHOTOS_BLOB_ENDPOINT: "not a url", AZURE_CLIENT_ID: "x" },
      { PHOTOS_BLOB_ENDPOINT: "https://a.blob.core.windows.net" },
      { PHOTOS_BLOB_CONNECTION: "garbage" },
    ]) {
      expect(await createOriginalStore(env).stat(NAME)).toEqual({
        ok: false,
        error: "not_configured",
      });
    }
  });
});
