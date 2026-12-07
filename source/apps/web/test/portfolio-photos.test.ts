import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { launchPhotos } from "./content-helpers";

const seedPhotoDir = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
  "packages",
  "server",
  "seed",
  "photos",
);

const webPublicDir = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "public",
);

const maxSide = 1600;
const maxBytes = 400 * 1024;

/** Reads the width and height from a JPEG's start-of-frame segment. */
function jpegSize(bytes: Buffer): { width: number; height: number } {
  if (bytes.readUInt16BE(0) !== 0xffd8) throw new Error("not a JPEG");
  let offset = 2;
  // A frame segment needs 9 bytes: marker, length, precision, height, width.
  while (offset + 9 <= bytes.length) {
    if (bytes[offset] !== 0xff) throw new Error("bad JPEG marker");
    const marker = bytes.readUInt8(offset + 1);
    const length = bytes.readUInt16BE(offset + 2);
    const isFrame =
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc;
    if (isFrame) {
      return {
        height: bytes.readUInt16BE(offset + 5),
        width: bytes.readUInt16BE(offset + 7),
      };
    }
    offset += 2 + length;
  }
  throw new Error("no JPEG frame found");
}

describe("F-06 portfolio photos", () => {
  it("F-06 AC-003 the launch content has 6 photos with distinct ids", () => {
    expect(launchPhotos).toHaveLength(6);
    expect(new Set(launchPhotos.map((photo) => photo.id)).size).toBe(6);
  });

  it("F-10 AC-034 the web app's public folder holds no portfolio photos", () => {
    expect(existsSync(join(webPublicDir, "portfolio"))).toBe(false);
  });

  for (const photo of launchPhotos) {
    it(`F-06 AC-003 ${photo.id} has a description in both languages, each its own`, () => {
      expect(photo.description.en.trim()).not.toBe("");
      expect(photo.description.es.trim()).not.toBe("");
      expect(photo.description.en).not.toBe(photo.description.es);
    });

    it(`F-06 AC-003 seed asset ${photo.id}.jpg exists, is a JPEG of at most 1600 px and 400 KB, and matches its record's size`, () => {
      const file = join(seedPhotoDir, `${photo.id}.jpg`);
      expect(statSync(file).size).toBeLessThanOrEqual(maxBytes);
      const size = jpegSize(readFileSync(file));
      expect(Math.max(size.width, size.height)).toBeLessThanOrEqual(maxSide);
      expect(size).toEqual({ width: photo.width, height: photo.height });
    });
  }
});
