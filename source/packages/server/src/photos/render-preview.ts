import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

// The preview image (F-17 AC-018 to AC-022): web size, upright, without
// metadata, with the F-02 watermark burned into the pixels. Errors carry only a
// code: never the file name, the content or the library's message.

/** Long edge of the preview, never enlarged (AC-018). */
export const PREVIEW_LONG_EDGE = 2000;
/** Share of the preview width the centred mark and name take (F-02). */
export const WATERMARK_WIDTH_SHARE = 0.62;
export const WATERMARK_OPACITY = 0.62;
export const WATERMARK_REPEAT_OPACITY = 0.32;
const JPEG_QUALITY = 80;

const CENTRE_VIEW = { width: 400, height: 220 };
const TILE_SIZE = 220;
/** The width at which the repeat tile is drawn at its own size. */
const TILE_REFERENCE_WIDTH = 1200;

export type PreviewError = "artwork_missing" | "invalid_image";

export type PreviewRender =
  | {
      readonly ok: true;
      readonly bytes: Uint8Array;
      readonly width: number;
      readonly height: number;
    }
  | { readonly ok: false; readonly error: PreviewError };

/** The two F-02 artwork files, as SVG text. */
export interface WatermarkArtwork {
  readonly centre: string;
  readonly tile: string;
}

// Built as a path, not `new URL(..., import.meta.url)`, so the web bundler
// does not try to bundle the folder (as in `seed/photo-assets.ts`).
const ASSETS = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "assets",
);

/** Reads the artwork files; a missing file gives `artwork_missing`. */
export async function readWatermarkArtwork(
  folder: string = ASSETS,
): Promise<
  | { readonly ok: true; readonly value: WatermarkArtwork }
  | { readonly ok: false; readonly error: "artwork_missing" }
> {
  try {
    const read = (name: string) => readFile(join(folder, name), "utf8");
    const [centre, tile] = await Promise.all([
      read("watermark.svg"),
      read("watermark-tile.svg"),
    ]);
    return { ok: true, value: { centre, tile } };
  } catch {
    return { ok: false, error: "artwork_missing" };
  }
}

/** The drawing inside the root `<svg>` element. */
const innerOf = (svg: string): string | null => {
  const open = svg.indexOf("<svg");
  const start = open < 0 ? -1 : svg.indexOf(">", open);
  const end = svg.lastIndexOf("</svg>");
  return start < 0 || end <= start ? null : svg.slice(start + 1, end);
};

function overlaySvg(
  width: number,
  height: number,
  artwork: WatermarkArtwork,
): string | null {
  const centre = innerOf(artwork.centre);
  const tile = innerOf(artwork.tile);
  if (centre === null || tile === null) return null;
  const scale = (width * WATERMARK_WIDTH_SHARE) / CENTRE_VIEW.width;
  const x = (width - CENTRE_VIEW.width * scale) / 2;
  const y = (height - CENTRE_VIEW.height * scale) / 2;
  const tileScale = width / TILE_REFERENCE_WIDTH;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
    `<defs><pattern id="repeat" patternUnits="userSpaceOnUse" width="${TILE_SIZE}" height="${TILE_SIZE}" patternTransform="scale(${tileScale})">${tile}</pattern></defs>` +
    `<rect width="${width}" height="${height}" fill="url(#repeat)" opacity="${WATERMARK_REPEAT_OPACITY}"/>` +
    `<g transform="translate(${x} ${y}) scale(${scale})" opacity="${WATERMARK_OPACITY}">${centre}</g>` +
    `</svg>`
  );
}

/** Makes the watermarked preview of one original. */
export async function renderPreview(
  original: Uint8Array,
  artwork: WatermarkArtwork | null,
): Promise<PreviewRender> {
  if (artwork === null) return { ok: false, error: "artwork_missing" };
  try {
    // `rotate()` turns the photo upright; sharp drops all metadata (EXIF,
    // GPS, owner) unless `withMetadata` is asked for.
    const base = await sharp(Buffer.from(original))
      .rotate()
      .resize({
        width: PREVIEW_LONG_EDGE,
        height: PREVIEW_LONG_EDGE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .toBuffer({ resolveWithObject: true });
    const { width, height } = base.info;
    const overlay = overlaySvg(width, height, artwork);
    if (overlay === null) return { ok: false, error: "artwork_missing" };
    const out = await sharp(base.data)
      .composite([{ input: Buffer.from(overlay) }])
      .jpeg({ quality: JPEG_QUALITY })
      .toBuffer({ resolveWithObject: true });
    return {
      ok: true,
      bytes: new Uint8Array(out.data),
      width: out.info.width,
      height: out.info.height,
    };
  } catch {
    return { ok: false, error: "invalid_image" };
  }
}
