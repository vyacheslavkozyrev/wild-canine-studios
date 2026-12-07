import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { processPhoto } from "../src/portfolio/process-photo";

async function jpeg(width: number, height: number, options = {}) {
  return new Uint8Array(
    await sharp({
      create: { width, height, channels: 3, background: "#aa5522" },
    })
      .jpeg()
      .withMetadata(options)
      .toBuffer(),
  );
}

/** A JPEG with a real EXIF GPS block (IFD3 holds the GPS fields). */
async function jpegWithGps(width: number, height: number) {
  return new Uint8Array(
    await sharp({
      create: { width, height, channels: 3, background: "#aa5522" },
    })
      .jpeg()
      .withExif({
        IFD0: { Copyright: "private" },
        IFD3: {
          GPSLatitudeRef: "N",
          GPSLatitude: "42/1 9/1 0/1",
          GPSLongitudeRef: "W",
          GPSLongitude: "87/1 57/1 0/1",
        },
      })
      .toBuffer(),
  );
}

function hasGpsPointer(exif: Buffer | undefined): boolean {
  // The GPS IFD pointer is tag 0x8825 in IFD0; EXIF here is little-endian
  // or big-endian, so look for the tag in both byte orders.
  if (exif === undefined) return false;
  return (
    exif.includes(Buffer.from([0x25, 0x88])) ||
    exif.includes(Buffer.from([0x88, 0x25]))
  );
}

async function okPhoto(bytes: Uint8Array) {
  const result = await processPhoto(bytes);
  if (!result.ok) throw new Error(`refused: ${result.error.code}`);
  return result.value;
}

describe("F-10 AC-004 processing sizes", () => {
  it("F-10 AC-004 makes a 2000 px web size and a 600 px thumbnail from a large photo", async () => {
    const photo = await okPhoto(await jpeg(4000, 3000));
    expect([photo.web.width, photo.web.height]).toEqual([2000, 1500]);
    expect([photo.thumb.width, photo.thumb.height]).toEqual([600, 450]);
    expect((await sharp(photo.web.bytes).metadata()).format).toBe("jpeg");
    expect(photo.web.bytes.length).toBeGreaterThan(0);
  });

  it("F-10 AC-004 never enlarges a smaller photo", async () => {
    const photo = await okPhoto(await jpeg(1500, 1000));
    expect([photo.web.width, photo.web.height]).toEqual([1500, 1000]);
    expect([photo.thumb.width, photo.thumb.height]).toEqual([600, 400]);
  });

  it("F-10 AC-004 accepts PNG and WebP", async () => {
    for (const format of ["png", "webp"] as const) {
      const image = sharp({
        create: { width: 1200, height: 1000, channels: 3, background: "#fff" },
      });
      const bytes = new Uint8Array(await image[format]().toBuffer());
      const photo = await okPhoto(bytes);
      expect(photo.web.width).toBe(1200);
    }
  });

  it("F-10 AC-004 turns an EXIF-rotated photo upright", async () => {
    const photo = await okPhoto(await jpeg(3000, 2000, { orientation: 6 }));
    expect([photo.web.width, photo.web.height]).toEqual([1333, 2000]);
  });
});

describe("F-10 AC-005 metadata", () => {
  it("F-10 AC-005 strips a real EXIF GPS position from both files", async () => {
    const source = await jpegWithGps(2000, 1500);
    expect(hasGpsPointer((await sharp(source).metadata()).exif)).toBe(true);
    const photo = await okPhoto(source);
    for (const file of [photo.web, photo.thumb]) {
      const meta = await sharp(file.bytes).metadata();
      expect(meta.exif).toBeUndefined();
      expect(meta.orientation).toBeUndefined();
      expect(Buffer.from(file.bytes).includes("Exif")).toBe(false);
    }
  });
});

describe("F-10 AC-006 refusals", () => {
  it("F-10 AC-006 refuses a non-image and an empty file", async () => {
    const text = new TextEncoder().encode("hello");
    expect(await processPhoto(text)).toEqual({
      ok: false,
      error: { code: "unsupported_type" },
    });
    expect(await processPhoto(new Uint8Array())).toEqual({
      ok: false,
      error: { code: "unsupported_type" },
    });
  });

  it("F-10 AC-006 refuses a corrupt image with invalid_image", async () => {
    const good = await jpeg(2000, 1500);
    const corrupt = good.slice(0, 40);
    expect(await processPhoto(corrupt)).toEqual({
      ok: false,
      error: { code: "invalid_image" },
    });
  });

  it("F-10 AC-006 refuses a photo under 1000 px", async () => {
    const result = await processPhoto(await jpeg(800, 600));
    expect(result).toEqual({ ok: false, error: { code: "too_small" } });
  });
});
