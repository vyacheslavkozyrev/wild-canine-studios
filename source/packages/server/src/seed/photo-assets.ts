import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

// The launch photos kept as seed assets (F-10 AC-034). Used by the seed script
// only; kept out of `seed.ts` so the web build does not bundle the folder.
const PHOTO_ASSETS = new URL("../../seed/photos/", import.meta.url);

/** Reads a launch photo's original file by its id. */
export const readPhotoAsset = async (id: string): Promise<Uint8Array> =>
  new Uint8Array(
    await readFile(fileURLToPath(new URL(`${id}.jpg`, PHOTO_ASSETS))),
  );
