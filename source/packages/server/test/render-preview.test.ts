import { describe, expect, it } from "vitest";
import sharp, { type Region } from "sharp";
import {
  PREVIEW_LONG_EDGE,
  readWatermarkArtwork,
  renderPreview,
  type WatermarkArtwork,
} from "../src/index.js";

const photo = (
  width: number,
  height: number,
  format: "jpeg" | "png" | "webp" = "jpeg",
  extra: { orientation?: number; exif?: boolean } = {},
) => {
  let image = sharp({
    create: { width, height, channels: 3, background: { r: 20, g: 20, b: 20 } },
  });
  if (extra.orientation !== undefined)
    image = image.withMetadata({ orientation: extra.orientation });
  if (extra.exif === true)
    image = image.withExifMerge({ IFD0: { Copyright: "Owner Name" } });
  return image[format]()
    .toBuffer()
    .then((b) => new Uint8Array(b));
};

const loaded = async (): Promise<WatermarkArtwork> => {
  const art = await readWatermarkArtwork();
  if (!art.ok) throw new Error("artwork");
  return art.value;
};

// Mean brightness of a region of a dark photo: the white watermark raises it.
const mean = async (bytes: Uint8Array, region: Region) => {
  const cropped = await sharp(Buffer.from(bytes)).extract(region).toBuffer();
  const stats = await sharp(cropped).stats();
  return stats.channels[0]?.mean ?? 0;
};

const whole = (width: number, height: number) => ({
  left: 0,
  top: 0,
  width,
  height,
});

describe("renderPreview", () => {
  it("F-17 AC-018 long edge at most 2000, never enlarged, proportions kept", async () => {
    const art = await loaded();
    const big = await renderPreview(await photo(3000, 2000), art);
    const small = await renderPreview(await photo(800, 600), art);
    if (!big.ok || !small.ok) throw new Error("render");
    expect([big.width, big.height]).toEqual([PREVIEW_LONG_EDGE, 1333]);
    expect([small.width, small.height]).toEqual([800, 600]);
    expect((await sharp(Buffer.from(big.bytes)).metadata()).format).toBe(
      "jpeg",
    );
  });

  it("F-17 AC-019 turns the photo upright and removes all metadata", async () => {
    const art = await loaded();
    const src = await photo(400, 200, "jpeg", { orientation: 6, exif: true });
    expect((await sharp(Buffer.from(src)).metadata()).exif).toBeDefined();
    const out = await renderPreview(src, art);
    if (!out.ok) throw new Error("render");
    const meta = await sharp(Buffer.from(out.bytes)).metadata();
    expect([meta.width, meta.height]).toEqual([200, 400]);
    expect(meta.exif).toBeUndefined();
    expect(meta.icc).toBeUndefined();
    expect(meta.xmp).toBeUndefined();
  });

  it("F-17 AC-020 burns the watermark into the pixels, same share on portrait and landscape", async () => {
    const art = await loaded();
    const plain = await mean(await photo(1000, 800), whole(1000, 800));
    for (const [w, h] of [
      [1000, 800],
      [800, 1000],
    ] as const) {
      const out = await renderPreview(await photo(w, h), art);
      if (!out.ok) throw new Error("render");
      // The mark's box is 62% of the width, centred; the rest has the repeat only.
      const boxW = Math.round(w * 0.62);
      const boxH = Math.round(boxW * 0.55);
      const box = {
        left: Math.round((w - boxW) / 2),
        top: Math.round((h - boxH) / 2),
        width: boxW,
        height: boxH,
      };
      const inside = await mean(out.bytes, box);
      const edge = await mean(out.bytes, {
        left: 0,
        top: 0,
        width: boxW,
        height: boxH,
      });
      expect(inside).toBeGreaterThan(edge + 4);
      expect(edge).toBeGreaterThan(plain + 1);
    }
  });

  it("F-17 AC-021 a missing artwork gives a code and no image", async () => {
    const art = await readWatermarkArtwork("/nonexistent-folder");
    expect(art).toEqual({ ok: false, error: "artwork_missing" });
    expect(await renderPreview(await photo(100, 100), null)).toEqual({
      ok: false,
      error: "artwork_missing",
    });
    expect(
      await renderPreview(await photo(100, 100), { centre: "x", tile: "y" }),
    ).toEqual({ ok: false, error: "artwork_missing" });
  });

  it.each(["png", "webp", "jpeg"] as const)(
    "F-17 AC-022 a %s original gives a JPEG preview",
    async (format) => {
      const out = await renderPreview(
        await photo(300, 200, format),
        await loaded(),
      );
      if (!out.ok) throw new Error("render");
      expect((await sharp(Buffer.from(out.bytes)).metadata()).format).toBe(
        "jpeg",
      );
    },
  );

  it("F-17 AC-022 a file that is not an image gives invalid_image", async () => {
    const text = new TextEncoder().encode("this is not a photo");
    expect(await renderPreview(text, await loaded())).toEqual({
      ok: false,
      error: "invalid_image",
    });
  });
});
