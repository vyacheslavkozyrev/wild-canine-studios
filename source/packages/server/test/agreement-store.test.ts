import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import {
  AGREEMENT_LINK_MINUTES,
  createAgreementStore,
  createBlobAgreementStore,
  createFolderAgreementStore,
  createMemoryAgreementStore,
  type AgreementContainer,
  type AgreementStore,
} from "../src/release/agreement-store";

const dirs: string[] = [];
afterAll(async () => {
  await Promise.all(
    dirs.map((dir) => rm(dir, { recursive: true, force: true })),
  );
});
async function tempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "wcs-agreements-"));
  dirs.push(dir);
  return dir;
}

const NOW = new Date("2026-12-11T10:00:00Z");

function contract(make: () => Promise<AgreementStore>) {
  it("F-15 AC-025 a put is read back, and a second put overwrites", async () => {
    const store = await make();
    expect(await store.put("rel-1.pdf", Uint8Array.from([1, 2]))).toEqual({
      ok: true,
      value: undefined,
    });
    await store.put("rel-1.pdf", Uint8Array.from([3]));
    expect(await store.get("rel-1.pdf")).toEqual({
      ok: true,
      value: Uint8Array.from([3]),
    });
  });

  it("F-15 AC-025 a missing copy is not_found", async () => {
    const store = await make();
    expect(await store.get("nope.pdf")).toEqual({
      ok: false,
      error: "not_found",
    });
  });

  it("F-15 AC-032 a name that could leave the store is refused", async () => {
    const store = await make();
    expect((await store.put("../x.pdf", Uint8Array.from([1]))).ok).toBe(false);
    expect(await store.get("../x.pdf")).toEqual({
      ok: false,
      error: "not_found",
    });
  });

  it("F-15 AC-032 a stored copy has a link", async () => {
    const store = await make();
    await store.put("rel-1.pdf", Uint8Array.from([1]));
    const url = await store.downloadUrl("rel-1.pdf", NOW);
    expect(url.ok).toBe(true);
  });

  it("F-15 AC-032 a missing or unsafe name has no link", async () => {
    const store = await make();
    const missing = { ok: false, error: "not_found" };
    expect(await store.downloadUrl("nope.pdf", NOW)).toEqual(missing);
    expect(await store.downloadUrl("../x.pdf", NOW)).toEqual(missing);
  });
}

describe("F-15 memory agreement store", () => {
  contract(async () => createMemoryAgreementStore());
});

describe("F-15 folder agreement store", () => {
  contract(async () => createFolderAgreementStore(await tempDir()));

  it("F-15 AC-032 the link is the admin route path", async () => {
    const store = createFolderAgreementStore(await tempDir());
    await store.put("rel-1.pdf", Uint8Array.from([1]));
    expect(await store.downloadUrl("rel-1.pdf", NOW)).toEqual({
      ok: true,
      value: "/api/admin/agreements/rel-1.pdf",
    });
  });
});

function fakeContainer(fail?: "404" | "500") {
  const files = new Map<string, Uint8Array>();
  const links: { name: string; startsOn: Date; expiresOn: Date }[] = [];
  const container: AgreementContainer = {
    async upload(name, bytes) {
      if (fail === "500") throw new Error("ana@example.com key=SECRET");
      files.set(name, bytes);
    },
    async download(name) {
      if (fail === "500") throw new Error("ana@example.com key=SECRET");
      const bytes = files.get(name);
      if (bytes === undefined)
        throw Object.assign(new Error("x"), { statusCode: 404 });
      return bytes;
    },
    async exists(name) {
      if (fail === "500") throw new Error("ana@example.com key=SECRET");
      return files.has(name);
    },
    async readUrl(name, startsOn, expiresOn) {
      if (fail === "500") throw new Error("ana@example.com key=SECRET");
      links.push({ name, startsOn, expiresOn });
      return `https://acct.blob.core.windows.net/agreements/${name}?sig=x`;
    },
  };
  return { container, links };
}

describe("F-15 blob agreement store", () => {
  contract(async () => createBlobAgreementStore(fakeContainer().container));

  it("F-15 AC-032 the link expires a few minutes after now", async () => {
    const { container, links } = fakeContainer();
    const store = createBlobAgreementStore(container);
    await store.put("rel-1.pdf", Uint8Array.from([1]));
    await store.downloadUrl("rel-1.pdf", NOW);
    expect(links[0]?.startsOn.getTime()).toBeLessThan(NOW.getTime());
    expect(links[0]?.expiresOn.getTime()).toBe(
      NOW.getTime() + AGREEMENT_LINK_MINUTES * 60_000,
    );
  });

  it("F-15 AC-025 a service failure is unavailable and leaks nothing", async () => {
    const store = createBlobAgreementStore(fakeContainer("500").container);
    const results = [
      await store.put("rel-1.pdf", Uint8Array.from([1])),
      await store.get("rel-1.pdf"),
      await store.downloadUrl("rel-1.pdf", NOW),
    ];
    for (const result of results) {
      expect(result).toEqual({ ok: false, error: "unavailable" });
    }
  });
});

describe("F-15 agreement store factory", () => {
  it("F-15 AC-025 picks the folder store from AGREEMENTS_DIR", async () => {
    const store = createAgreementStore({ AGREEMENTS_DIR: await tempDir() });
    await store.put("rel-1.pdf", Uint8Array.from([1]));
    expect((await store.get("rel-1.pdf")).ok).toBe(true);
  });

  it("F-15 AC-025 refuses a missing or malformed setting", () => {
    expect(() => createAgreementStore({})).toThrow(/AGREEMENTS_DIR/);
    expect(() =>
      createAgreementStore({
        AGREEMENTS_BLOB_ENDPOINT: "nope",
        AZURE_CLIENT_ID: "id",
      }),
    ).toThrow(/not a URL/);
    expect(() =>
      createAgreementStore({
        AGREEMENTS_BLOB_ENDPOINT: "https://acct.blob.core.windows.net",
      }),
    ).toThrow(/AZURE_CLIENT_ID/);
  });
});
