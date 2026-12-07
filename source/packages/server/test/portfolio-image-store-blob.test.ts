import { describe, expect, it } from "vitest";
import {
  createBlobImageStore,
  createPortfolioImageStore,
  type PortfolioContainer,
} from "../src/index";
import { imageStoreContract } from "./contracts/image-store";

const key = { id: "photo-1", version: "v1" };
const files = {
  web: Uint8Array.from([1, 2, 3]),
  thumb: Uint8Array.from([4, 5]),
};
const ADDRESS = "https://secretaccount.blob.core.windows.net";

function fakeContainer(
  fail?: () => unknown,
): PortfolioContainer & { names: string[] } {
  const blobs = new Map<string, Uint8Array>();
  const names: string[] = [];
  return {
    names,
    blob(name) {
      names.push(name);
      return {
        async upload(data) {
          if (fail) throw fail();
          blobs.set(name, Uint8Array.from(data));
        },
        async download() {
          if (fail) throw fail();
          const data = blobs.get(name);
          if (data === undefined) {
            throw Object.assign(new Error(`${ADDRESS}/${name} not found`), {
              statusCode: 404,
            });
          }
          return Uint8Array.from(data);
        },
        async deleteIfExists() {
          if (fail) throw fail();
          blobs.delete(name);
        },
      };
    },
  };
}

describe("F-10 AC-007 blob image store", () => {
  imageStoreContract(async () => createBlobImageStore(fakeContainer()));

  it("F-10 AC-007 names the blobs <id>/<version>/web.jpg and thumb.jpg", async () => {
    const container = fakeContainer();
    await createBlobImageStore(container).save(key, files);
    expect(container.names).toEqual([
      "photo-1/v1/web.jpg",
      "photo-1/v1/thumb.jpg",
    ]);
  });

  it("F-10 AC-007 a network error is unavailable, with no address in the error", async () => {
    const store = createBlobImageStore(
      fakeContainer(() => new Error(`connect ECONNREFUSED ${ADDRESS}`)),
    );
    const results = [
      await store.save(key, files),
      await store.read(key, "web"),
      await store.delete(key),
    ];
    for (const result of results) {
      expect(result).toEqual({ ok: false, error: { code: "unavailable" } });
      expect(JSON.stringify(result)).not.toContain("secretaccount");
    }
  });

  it("F-10 AC-007 a 500 answer is unavailable, a 404 is not_found", async () => {
    const server = createBlobImageStore(
      fakeContainer(() => Object.assign(new Error("x"), { statusCode: 500 })),
    );
    expect(await server.read(key, "web")).toEqual({
      ok: false,
      error: { code: "unavailable" },
    });
    const missing = createBlobImageStore(
      fakeContainer(() => Object.assign(new Error("x"), { statusCode: 404 })),
    );
    expect(await missing.read(key, "web")).toEqual({
      ok: false,
      error: { code: "not_found" },
    });
  });
});

describe("F-10 AC-037 blob image store factory", () => {
  it("F-10 AC-037 builds the Blob store from PORTFOLIO_BLOB_ENDPOINT", async () => {
    const store = await createPortfolioImageStore({
      PORTFOLIO_BLOB_ENDPOINT: ADDRESS,
      AZURE_CLIENT_ID: "client-id",
    });
    expect(typeof store.save).toBe("function");
  });

  it("F-10 AC-037 builds the Blob store with the Azure CLI sign-in when COSMOS_AUTH opts in, no client id needed", async () => {
    const store = await createPortfolioImageStore({
      PORTFOLIO_BLOB_ENDPOINT: ADDRESS,
      COSMOS_AUTH: "azure-cli",
    });
    expect(typeof store.save).toBe("function");
  });

  it("F-10 AC-037 names the variable that is missing or invalid", async () => {
    await expect(
      createPortfolioImageStore({ PORTFOLIO_BLOB_ENDPOINT: ADDRESS }),
    ).rejects.toThrow(/AZURE_CLIENT_ID/);
    await expect(
      createPortfolioImageStore({
        PORTFOLIO_BLOB_ENDPOINT: "not a url",
        AZURE_CLIENT_ID: "c",
      }),
    ).rejects.toThrow(/PORTFOLIO_BLOB_ENDPOINT/);
  });
});
