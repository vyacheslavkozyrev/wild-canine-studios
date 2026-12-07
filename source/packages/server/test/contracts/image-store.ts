import { describe, expect, it } from "vitest";
import type { PortfolioImageStore } from "../../src/index";

// The contract suite of the portfolio image store (F-10 AC-007), run against
// the memory and the folder implementations.

const key = { id: "photo-1", version: "v1" };
const files = {
  web: Uint8Array.from([1, 2, 3]),
  thumb: Uint8Array.from([4, 5]),
};

export function imageStoreContract(
  make: () => Promise<PortfolioImageStore>,
): void {
  describe("F-10 AC-007 image store contract", () => {
    it("F-10 AC-007 reads back what it saved", async () => {
      const store = await make();
      expect((await store.save(key, files)).ok).toBe(true);
      expect(await store.read(key, "web")).toEqual({
        ok: true,
        value: files.web,
      });
      expect(await store.read(key, "thumb")).toEqual({
        ok: true,
        value: files.thumb,
      });
    });

    it("F-10 AC-007 answers not_found for a missing file", async () => {
      const store = await make();
      expect(await store.read(key, "web")).toEqual({
        ok: false,
        error: { code: "not_found" },
      });
    });

    it("F-10 AC-007 keeps versions apart", async () => {
      const store = await make();
      await store.save(key, files);
      const other = await store.read({ ...key, version: "v2" }, "web");
      expect(other.ok).toBe(false);
    });

    it("F-10 AC-007 replaces a saved version", async () => {
      const store = await make();
      await store.save(key, files);
      await store.save(key, { web: Uint8Array.from([9]), thumb: files.thumb });
      expect(await store.read(key, "web")).toEqual({
        ok: true,
        value: Uint8Array.from([9]),
      });
    });

    it("F-10 AC-007 deletes both files, and deleting again is not an error", async () => {
      const store = await make();
      await store.save(key, files);
      expect((await store.delete(key)).ok).toBe(true);
      expect((await store.read(key, "web")).ok).toBe(false);
      expect((await store.read(key, "thumb")).ok).toBe(false);
      expect((await store.delete(key)).ok).toBe(true);
    });
  });
}
