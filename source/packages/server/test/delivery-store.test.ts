import { describe, expect, it } from "vitest";
import {
  attachmentDisposition,
  DOWNLOAD_LINK_MINUTES,
  isZipBlobName,
  notConfiguredDeliveryStore,
  zipBlobName,
  type DeliveryStore,
} from "../src/delivery/store";
import { createMemoryDeliveryStore } from "../src/delivery/store-memory";
import {
  createBlobDeliveryStore,
  createBlobDeliveryStoreFromConnection,
  createDeliveryStore,
  uploadCounted,
  type DeliveryBlobs,
} from "../src/delivery/store-blob";

const NOW = new Date("2026-12-15T10:00:00Z");
const ORIGINAL = "bk-1/ph-1";
const ZIP = zipBlobName("bk-1");
const AZURITE =
  "DefaultEndpointsProtocol=http;AccountName=devstoreaccount1;AccountKey=Eby8vdM02xNOcqFlqUwJPLlmEtlCDXJ1OUzFT50uSRZ6IFsuFq2UVErCz4I6tq/K1SZFPTOtr/KBHBeksoGMGw==;BlobEndpoint=http://127.0.0.1:10000/devstoreaccount1;";

const plain = (url: string): string =>
  decodeURIComponent(url.replace(/\+/g, " "));

async function* pieces(...parts: number[][]): AsyncIterable<Uint8Array> {
  for (const part of parts) yield Uint8Array.from(part);
}

async function collect(source: AsyncIterable<Uint8Array>): Promise<number[]> {
  const out: number[] = [];
  for await (const chunk of source) out.push(...chunk);
  return out;
}

interface Harness {
  store: DeliveryStore;
  putOriginal(name: string, bytes: number[]): void;
  zip(name: string): number[] | undefined;
  leftovers(): string[];
  leaveUnfinished(name: string): void;
}

function memoryHarness(): Harness {
  const store = createMemoryDeliveryStore();
  return {
    store,
    putOriginal: (name, bytes) =>
      store.putOriginal(name, Uint8Array.from(bytes)),
    zip: (name) => {
      const bytes = store.zip(name);
      return bytes === undefined ? undefined : [...bytes];
    },
    leftovers: () => store.zipNames().filter((name) => name.endsWith(".tmp")),
    leaveUnfinished: (name) =>
      store.putUnfinishedZip(name, Uint8Array.from([9])),
  };
}

function fakeBlobs() {
  const originals = new Map<string, number[]>();
  const deliveries = new Map<string, number[]>();
  const blobs: DeliveryBlobs = {
    async readUrl(container, name, disposition, _startsOn, expiresOn) {
      return `https://storage.example/${container}/${name}?sp=r&se=${expiresOn.toISOString()}&rscd=${encodeURIComponent(disposition)}`;
    },
    async exists(container, name) {
      return (container === "originals" ? originals : deliveries).has(name);
    },
    async open(name) {
      const bytes = originals.get(name);
      if (bytes === undefined) throw { statusCode: 404 };
      return pieces(bytes);
    },
    async upload(name, source) {
      const bytes = await collect(source);
      deliveries.set(name, bytes);
      return bytes.length;
    },
    async rename(from, to) {
      const bytes = deliveries.get(from);
      if (bytes === undefined) throw new Error("missing");
      deliveries.set(to, bytes);
      deliveries.delete(from);
    },
    async deleteIfExists(name) {
      deliveries.delete(name);
    },
  };
  return { blobs, originals, deliveries };
}

function blobHarness(): Harness {
  const { blobs, originals, deliveries } = fakeBlobs();
  return {
    store: createBlobDeliveryStore(blobs),
    putOriginal: (name, bytes) => void originals.set(name, bytes),
    zip: (name) => deliveries.get(name),
    leftovers: () => [...deliveries.keys()].filter((n) => n.endsWith(".tmp")),
    leaveUnfinished: (name) => void deliveries.set(`${name}.tmp`, [9]),
  };
}

function contract(make: () => Harness) {
  it("F-20 AC-002 the original link is read-only, short and carries the download name", async () => {
    const h = make();
    h.putOriginal(ORIGINAL, [1]);
    const issued = await h.store.originalReadLink(ORIGINAL, "IMG 1.jpg", NOW);
    expect(issued.ok).toBe(true);
    if (!issued.ok) return;
    expect(plain(issued.value)).toContain("2026-12-15T10:15:00");
    expect(plain(issued.value)).toContain("attachment;");
    expect(plain(issued.value)).toContain("IMG 1.jpg");
    expect(DOWNLOAD_LINK_MINUTES).toBeLessThanOrEqual(15);
  });

  it("F-20 AC-009 a missing original gives not_found and no link", async () => {
    const h = make();
    expect(await h.store.originalReadLink(ORIGINAL, "a.jpg", NOW)).toEqual({
      ok: false,
      error: "not_found",
    });
    expect(await h.store.openOriginalStream(ORIGINAL)).toEqual({
      ok: false,
      error: "not_found",
    });
  });

  it.each(["../x", "a/b/c", "bk-1", "bk-1/ph-1.jpg/", ""])(
    "F-20 AC-009 refuses the original name %j",
    async (name) => {
      const h = make();
      expect((await h.store.originalReadLink(name, "a.jpg", NOW)).ok).toBe(
        false,
      );
      expect((await h.store.openOriginalStream(name)).ok).toBe(false);
    },
  );

  it("F-20 AC-010 two presses give links for the same blob made independently, each from its own time", async () => {
    const h = make();
    h.putOriginal(ORIGINAL, [1]);
    const first = await h.store.originalReadLink(ORIGINAL, "a.jpg", NOW);
    const later = new Date(NOW.getTime() + 20 * 60_000);
    const second = await h.store.originalReadLink(ORIGINAL, "a.jpg", later);
    expect(first.ok && second.ok).toBe(true);
    if (first.ok && second.ok) {
      expect(plain(first.value)).toContain("10:15:00");
      expect(plain(second.value)).toContain("10:35:00");
      expect(second.value).not.toBe(first.value);
    }
  });

  it("F-20 AC-017 the zip is written and read back under its final name only", async () => {
    const h = make();
    expect(await h.store.writeZip(ZIP, pieces([1, 2], [3]))).toEqual({
      ok: true,
      value: { size: 3 },
    });
    expect(h.zip(ZIP)).toEqual([1, 2, 3]);
    expect(h.leftovers()).toEqual([]);
  });

  it("F-20 AC-017 a source that fails half-way leaves no zip and no temporary blob", async () => {
    const h = make();
    const broken = (async function* () {
      yield Uint8Array.from([1]);
      throw new Error("https://secret.example broke");
    })();
    expect(await h.store.writeZip(ZIP, broken)).toEqual({
      ok: false,
      error: "unavailable",
    });
    expect(h.zip(ZIP)).toBeUndefined();
    expect(h.leftovers()).toEqual([]);
  });

  it("F-20 AC-017 a rerun replaces what a crash left", async () => {
    const h = make();
    h.leaveUnfinished(ZIP);
    expect((await h.store.writeZip(ZIP, pieces([7, 8]))).ok).toBe(true);
    expect(h.zip(ZIP)).toEqual([7, 8]);
    expect(h.leftovers()).toEqual([]);
  });

  it("F-20 AC-020 the zip link needs a finished zip and carries the studio's name", async () => {
    const h = make();
    expect(
      await h.store.zipReadLink(ZIP, "wild-canine-studios-2026-12-01.zip", NOW),
    ).toEqual({ ok: false, error: "not_found" });
    await h.store.writeZip(ZIP, pieces([1]));
    const issued = await h.store.zipReadLink(
      ZIP,
      "wild-canine-studios-2026-12-01.zip",
      NOW,
    );
    expect(issued.ok).toBe(true);
    if (issued.ok) {
      expect(plain(issued.value)).toContain("2026-12-15T10:15:00");
      expect(plain(issued.value)).toContain(
        "wild-canine-studios-2026-12-01.zip",
      );
    }
  });

  it("F-20 AC-017 refuses a zip name that is not a booking zip", async () => {
    const h = make();
    expect((await h.store.writeZip("../x.zip", pieces([1]))).ok).toBe(false);
    expect((await h.store.zipReadLink("x", "a.zip", NOW)).ok).toBe(false);
  });

  it("F-20 AC-017 the stream of an original gives its bytes", async () => {
    const h = make();
    h.putOriginal(ORIGINAL, [4, 5]);
    const opened = await h.store.openOriginalStream(ORIGINAL);
    expect(opened.ok).toBe(true);
    if (opened.ok) expect(await collect(opened.value)).toEqual([4, 5]);
  });
}

describe("F-20 the memory delivery store", () => {
  contract(memoryHarness);
});

describe("F-20 the Blob delivery store", () => {
  contract(blobHarness);

  it("F-20 AC-009 a storage failure is unavailable without the SDK message", async () => {
    const { blobs } = fakeBlobs();
    const store = createBlobDeliveryStore({
      ...blobs,
      exists: async () => {
        throw new Error("https://secret.blob.core.windows.net broke");
      },
    });
    expect(await store.originalReadLink(ORIGINAL, "a.jpg", NOW)).toEqual({
      ok: false,
      error: "unavailable",
    });
  });
});

describe("F-20 AC-002 the Azurite store", () => {
  it("is built from the connection string without calling the network", () => {
    expect(createDeliveryStore({ PHOTOS_BLOB_CONNECTION: AZURITE })).not.toBe(
      notConfiguredDeliveryStore,
    );
    expect(createBlobDeliveryStoreFromConnection(AZURITE)).toBeDefined();
  });
});

describe("F-20 AC-003 the link is made on the call", () => {
  it("an unconfigured store issues nothing", async () => {
    expect(
      await notConfiguredDeliveryStore.originalReadLink(ORIGINAL, "a.jpg", NOW),
    ).toEqual({ ok: false, error: "not_configured" });
    for (const env of [
      {},
      { PHOTOS_BLOB_ENDPOINT: "not a url", AZURE_CLIENT_ID: "x" },
      { PHOTOS_BLOB_CONNECTION: "garbage" },
    ]) {
      expect(
        await createDeliveryStore(env).zipReadLink(ZIP, "a.zip", NOW),
      ).toEqual({ ok: false, error: "not_configured" });
    }
  });
});

describe("F-20 AC-002 the disposition header and names", () => {
  it("keeps the attachment form and drops path parts, quotes and controls", () => {
    expect(attachmentDisposition('a/../b"\n.jpg')).toBe(
      "attachment; filename=\"b.jpg\"; filename*=UTF-8''b.jpg",
    );
    expect(attachmentDisposition("Ñandú.jpg")).toContain(
      "filename*=UTF-8''%C3%91and%C3%BA.jpg",
    );
    expect(attachmentDisposition("it's (1).jpg")).toContain(
      "filename*=UTF-8''it%27s%20%281%29.jpg",
    );
    expect(attachmentDisposition("")).toContain('filename="download"');
  });

  it("the zip blob name comes from the booking id only", () => {
    expect(isZipBlobName(zipBlobName("bk-1"))).toBe(true);
    expect(() => zipBlobName("../x")).toThrow();
  });
});

describe("F-20 blob upload pieces", () => {
  it("F-20 AC-014 AC-016 AC-018 hands Buffer pieces to the SDK upload and counts the size", async () => {
    const seen: unknown[] = [];
    const client = {
      async uploadStream(stream: AsyncIterable<unknown>) {
        for await (const piece of stream) seen.push(piece);
      },
    };
    const whole = Uint8Array.from([1, 2, 3, 4, 5, 6]);
    const size = await uploadCounted(
      client,
      (async function* () {
        yield whole.subarray(1, 4);
        yield Uint8Array.from([9, 9]);
      })(),
    );
    expect(size).toBe(5);
    expect(seen).toHaveLength(2);
    for (const piece of seen) expect(Buffer.isBuffer(piece)).toBe(true);
    expect([...(seen[0] as Buffer)]).toEqual([2, 3, 4]);
  });

  it("F-20 AC-014 a source error reaches the upload as a stream error and rejects it", async () => {
    const client = {
      uploadStream(stream: import("node:stream").Readable) {
        return new Promise<void>((resolve, reject) => {
          stream.on("error", reject);
          stream.on("end", resolve);
          stream.resume();
        });
      },
    };
    await expect(
      uploadCounted(
        client,
        (async function* () {
          yield Uint8Array.from([1]);
          throw new Error("source_failed");
        })(),
      ),
    ).rejects.toThrow("source_failed");
  });
});
