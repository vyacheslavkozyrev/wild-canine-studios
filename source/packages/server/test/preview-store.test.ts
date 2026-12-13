import { describe, expect, it } from "vitest";
import {
  createBlobPreviewStore,
  createBlobPreviewStoreFromConnection,
  createMemoryPreviewStore,
  createPreviewStore,
  PREVIEW_LINK_MINUTES,
  type PreviewContainer,
  type PreviewStore,
} from "../src/photos/preview-store";
import {
  createAzurePreviewQueue,
  createInMemoryPreviewQueue,
  createPreviewQueue,
  parsePreviewMessage,
  previewMessage,
} from "../src/photos/preview-queue";

const NOW = new Date("2026-12-12T10:00:00Z");
const NAME = "bk-1/ph-1.jpg";

function contract(make: () => PreviewStore) {
  it("F-17 AC-031 put then get gives the bytes; a missing blob is not_found", async () => {
    const store = make();
    expect(await store.get(NAME)).toEqual({ ok: false, error: "not_found" });
    expect((await store.put(NAME, Uint8Array.from([1, 2]))).ok).toBe(true);
    expect(await store.get(NAME)).toEqual({
      ok: true,
      value: Uint8Array.from([1, 2]),
    });
  });

  it("F-17 AC-027 delete removes the blob and is repeatable", async () => {
    const store = make();
    await store.put(NAME, Uint8Array.from([1]));
    expect((await store.delete(NAME)).ok).toBe(true);
    expect((await store.delete(NAME)).ok).toBe(true);
    expect((await store.get(NAME)).ok).toBe(false);
  });

  it("F-17 AC-031 the read link lasts at most five minutes", async () => {
    const store = make();
    await store.put(NAME, Uint8Array.from([1]));
    const issued = await store.issueReadUrl(NAME, NOW);
    expect(issued.ok).toBe(true);
    if (issued.ok) expect(issued.value).toContain("2026-12-12T10:05:00");
    expect(PREVIEW_LINK_MINUTES).toBeLessThanOrEqual(5);
  });

  it.each(["../x.jpg", "a/b/c.jpg", "bk-1/ph-1", "bk-1/ph-1.png", ""])(
    "F-17 AC-027 refuses the blob name %j",
    async (name) => {
      const store = make();
      expect((await store.put(name, Uint8Array.from([1]))).ok).toBe(false);
      expect((await store.issueReadUrl(name, NOW)).ok).toBe(false);
    },
  );
}

describe("F-17 the memory preview store", () => {
  contract(() => createMemoryPreviewStore());
});

function fakeContainer(): PreviewContainer {
  const files = new Map<string, Uint8Array>();
  return {
    async upload(name, bytes) {
      files.set(name, bytes);
    },
    async download(name) {
      const bytes = files.get(name);
      if (bytes === undefined) throw { statusCode: 404 };
      return bytes;
    },
    async deleteIfExists(name) {
      files.delete(name);
    },
    async readUrl(name, _startsOn, expiresOn) {
      if (!files.has(name)) throw { statusCode: 404 };
      return `https://storage.example/previews/${name}?se=${expiresOn.toISOString()}`;
    },
  };
}

describe("F-17 the Blob preview store", () => {
  contract(() => createBlobPreviewStore(fakeContainer()));

  it("F-17 AC-027 a storage failure is unavailable without the SDK message", async () => {
    const store = createBlobPreviewStore({
      ...fakeContainer(),
      download: async () => {
        throw new Error("https://secret.blob.core.windows.net broke");
      },
    });
    expect(await store.get(NAME)).toEqual({ ok: false, error: "unavailable" });
  });
});

describe("F-17 AC-031 the Azurite read link", () => {
  const AZURITE =
    "DefaultEndpointsProtocol=http;AccountName=devstoreaccount1;AccountKey=Eby8vdM02xNOcqFlqUwJPLlmEtlCDXJ1OUzFT50uSRZ6IFsuFq2UVErCz4I6tq/K1SZFPTOtr/KBHBeksoGMGw==;BlobEndpoint=http://127.0.0.1:10000/devstoreaccount1;";

  it("signs read-only permission for one blob, expiring in five minutes", async () => {
    const issued = await createBlobPreviewStoreFromConnection(
      AZURITE,
    ).issueReadUrl(NAME, NOW);
    expect(issued.ok).toBe(true);
    if (!issued.ok) return;
    const url = new URL(issued.value);
    expect(url.pathname).toBe("/devstoreaccount1/previews/bk-1/ph-1.jpg");
    expect(url.searchParams.get("sp")).toBe("r");
    expect(url.searchParams.get("se")).toBe("2026-12-12T10:05:00Z");
    expect(url.searchParams.get("sr")).toBe("b");
  });
});

describe("F-17 AC-047 without a setting", () => {
  it("the stores and the queue answer not_configured", async () => {
    for (const env of [
      {},
      { PHOTOS_BLOB_ENDPOINT: "not a url", AZURE_CLIENT_ID: "x" },
      { PHOTOS_BLOB_CONNECTION: "garbage" },
    ]) {
      expect(await createPreviewStore(env).get(NAME)).toEqual({
        ok: false,
        error: "not_configured",
      });
    }
    for (const env of [{}, { PHOTOS_QUEUE_ENDPOINT: "not a url" }]) {
      expect(createPreviewQueue(env).configured).toBe(false);
      expect(await createPreviewQueue(env).enqueue("bk-1", "ph-1")).toEqual({
        ok: false,
        reason: "not_configured",
      });
    }
  });
});

describe("F-17 AC-015 the preview queue", () => {
  it("the message holds the two ids only and parses back", () => {
    const text = previewMessage("bk-1", "ph-1");
    expect(JSON.parse(text)).toEqual({ bookingId: "bk-1", photoId: "ph-1" });
    expect(parsePreviewMessage(text)).toEqual({
      bookingId: "bk-1",
      photoId: "ph-1",
    });
  });

  it.each([
    "nope",
    "[]",
    "{}",
    '{"bookingId":"a"}',
    '{"bookingId":"a","photoId":""}',
    '{"bookingId":"a","photoId":"b","fileName":"x.jpg"}',
  ])("F-17 AC-015 rejects the message %j", (text) => {
    expect(parsePreviewMessage(text)).toBeNull();
  });

  it("F-17 AC-015 the in-memory queue records a message and can fail", async () => {
    const queue = createInMemoryPreviewQueue();
    expect(await queue.enqueue("bk-1", "ph-1")).toEqual({ ok: true });
    expect(queue.messages).toEqual([previewMessage("bk-1", "ph-1")]);
    queue.failWith = "unavailable";
    expect(await queue.enqueue("bk-1", "ph-2")).toEqual({
      ok: false,
      reason: "unavailable",
    });
  });

  it("F-17 AC-015 the Azure queue sends base64 and hides a failure's detail", async () => {
    const sent: string[] = [];
    const queue = createAzurePreviewQueue(
      {
        createIfNotExists: async () => undefined,
        sendMessage: async (text) => void sent.push(text),
      },
      { createIfMissing: true },
    );
    expect(await queue.enqueue("bk-1", "ph-1")).toEqual({ ok: true });
    expect(Buffer.from(sent[0] ?? "", "base64").toString("utf8")).toBe(
      previewMessage("bk-1", "ph-1"),
    );
    const broken = createAzurePreviewQueue(
      {
        createIfNotExists: async () => undefined,
        sendMessage: async () => {
          throw new Error("key=secret");
        },
      },
      { createIfMissing: false },
    );
    expect(await broken.enqueue("bk-1", "ph-1")).toEqual({
      ok: false,
      reason: "unavailable",
    });
  });
});
