import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import {
  createFolderImageStore,
  createMemoryImageStore,
  createPortfolioImageStore,
} from "../src/index";
import { imageStoreContract } from "./contracts/image-store";

const dirs: string[] = [];
afterAll(async () => {
  await Promise.all(
    dirs.map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

async function tempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "wcs-images-"));
  dirs.push(dir);
  return dir;
}

describe("F-10 AC-007 memory image store", () => {
  imageStoreContract(async () => createMemoryImageStore());
});

describe("F-10 AC-007 folder image store", () => {
  imageStoreContract(async () => createFolderImageStore(await tempDir()));

  it("F-10 AC-007 never reads outside its folder", async () => {
    const store = createFolderImageStore(await tempDir());
    const result = await store.read({ id: "..", version: "x" }, "web");
    expect(result).toEqual({ ok: false, error: { code: "not_found" } });
    const saved = await store.save(
      { id: "../x", version: "v" },
      {
        web: Uint8Array.from([1]),
        thumb: Uint8Array.from([1]),
      },
    );
    expect(saved.ok).toBe(false);
  });

  it("F-10 AC-007 an unusable folder is unavailable, with no path in the error", async () => {
    const dir = await tempDir();
    // A file where the folder should be makes every write fail.
    const blocked = join(dir, "blocked");
    await writeFile(blocked, "x");
    const store = createFolderImageStore(blocked);
    const result = await store.save(
      { id: "a", version: "v" },
      {
        web: Uint8Array.from([1]),
        thumb: Uint8Array.from([1]),
      },
    );
    expect(result).toEqual({ ok: false, error: { code: "unavailable" } });
  });
});

describe("F-10 AC-007 image store factory", () => {
  it("F-10 AC-007 builds the folder store from PORTFOLIO_IMAGE_DIR", async () => {
    const store = await createPortfolioImageStore({
      PORTFOLIO_IMAGE_DIR: await tempDir(),
    });
    const key = { id: "p", version: "v" };
    await store.save(key, {
      web: Uint8Array.from([1]),
      thumb: Uint8Array.from([2]),
    });
    expect((await store.read(key, "thumb")).ok).toBe(true);
  });

  it("F-10 AC-007 treats an empty value as missing and names the variables", async () => {
    await expect(
      createPortfolioImageStore({ PORTFOLIO_IMAGE_DIR: " " }),
    ).rejects.toThrow(/PORTFOLIO_IMAGE_DIR/);
    await expect(createPortfolioImageStore({})).rejects.toThrow(
      /PORTFOLIO_BLOB_ENDPOINT/,
    );
  });
});
