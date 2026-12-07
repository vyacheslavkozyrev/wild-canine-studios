import { checkUpload, detectImageType, err, ok, type Result } from "@wcs/core";
import sharp from "sharp";

/** Long edge of the web size, never enlarged (F-10 decision 33). */
export const WEB_LONG_EDGE = 2000;
/** Long edge of the thumbnail. */
export const THUMB_LONG_EDGE = 600;

const JPEG_QUALITY = 82;

export interface ProcessedFile {
  readonly bytes: Uint8Array;
  readonly width: number;
  readonly height: number;
}

export interface ProcessedPhoto {
  readonly web: ProcessedFile;
  readonly thumb: ProcessedFile;
}

async function makeFile(
  source: Buffer,
  longEdge: number,
): Promise<ProcessedFile> {
  // `rotate()` turns the photo upright from its orientation tag; sharp drops
  // all metadata (EXIF, GPS) unless `withMetadata` is asked for.
  const { data, info } = await sharp(source)
    .rotate()
    .resize({
      width: longEdge,
      height: longEdge,
      fit: "inside",
      withoutEnlargement: true,
    })
    .jpeg({ quality: JPEG_QUALITY })
    .toBuffer({ resolveWithObject: true });
  return {
    bytes: new Uint8Array(data),
    width: info.width,
    height: info.height,
  };
}

/**
 * Checks an uploaded photo and makes its two stored files. Errors carry only a
 * code: never the file name or content (F-10 AC-004, AC-005, AC-006).
 */
export async function processPhoto(
  bytes: Uint8Array,
): Promise<Result<ProcessedPhoto>> {
  const type = detectImageType(bytes);
  if (type === null) return err("unsupported_type");

  const source = Buffer.from(bytes);
  let longEdge: number;
  try {
    const meta = await sharp(source).metadata();
    const swapped = (meta.orientation ?? 1) >= 5;
    const width = swapped ? meta.height : meta.width;
    const height = swapped ? meta.width : meta.height;
    if (width === undefined || height === undefined) {
      return err("invalid_image");
    }
    longEdge = Math.max(width, height);
  } catch {
    return err("invalid_image");
  }

  const checked = checkUpload({ type, bytes: bytes.length, longEdge });
  if (!checked.ok) return checked;

  try {
    const [web, thumb] = await Promise.all([
      makeFile(source, WEB_LONG_EDGE),
      makeFile(source, THUMB_LONG_EDGE),
    ]);
    return ok({ web, thumb });
  } catch {
    return err("invalid_image");
  }
}
