import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  failed,
  IMAGE_KINDS,
  stored,
  type ImageKey,
  type ImageKind,
  type PortfolioImageStore,
} from "./image-store.js";

// The folder store for local runs (F-10 AC-007): `<dir>/<id>/<version>/web.jpg`
// and `thumb.jpg`, the same names as the blobs. The folder is git-ignored.

const SAFE = /^[A-Za-z0-9_-]+$/;

const file = (kind: ImageKind): string => `${kind}.jpg`;

function isMissing(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ENOENT"
  );
}

export function createFolderImageStore(dir: string): PortfolioImageStore {
  // A key that could leave the folder is a file that is not there.
  const folder = (key: ImageKey): string | null =>
    SAFE.test(key.id) && SAFE.test(key.version)
      ? join(dir, key.id, key.version)
      : null;
  return {
    async save(key, files) {
      const target = folder(key);
      if (target === null) return failed("unavailable");
      try {
        await mkdir(target, { recursive: true });
        for (const kind of IMAGE_KINDS) {
          await writeFile(join(target, file(kind)), files[kind]);
        }
        return stored(undefined);
      } catch {
        return failed("unavailable");
      }
    },
    async read(key, kind) {
      const target = folder(key);
      if (target === null) return failed("not_found");
      try {
        return stored(new Uint8Array(await readFile(join(target, file(kind)))));
      } catch (error) {
        return failed(isMissing(error) ? "not_found" : "unavailable");
      }
    },
    async delete(key) {
      const target = folder(key);
      if (target === null) return stored(undefined);
      try {
        await rm(target, { recursive: true, force: true });
        return stored(undefined);
      } catch {
        return failed("unavailable");
      }
    },
  };
}
