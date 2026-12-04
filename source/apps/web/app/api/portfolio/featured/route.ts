import { readers } from "@wcs/server";
import { methodNotAllowed, publicJson } from "../../public-endpoint";

/**
 * The best photos of the portfolio (F-06 AC-004), each field picked by name
 * so nothing else leaves the server (AC-005).
 */
export async function GET(): Promise<Response> {
  const photos = await readers().portfolio.featuredPhotos();
  return publicJson({
    photos: photos.map((photo) => ({
      id: photo.id,
      imagePath: photo.imagePath,
      width: photo.width,
      height: photo.height,
      description: { en: photo.description.en, es: photo.description.es },
    })),
  });
}

export const POST = methodNotAllowed;
export const PUT = methodNotAllowed;
export const PATCH = methodNotAllowed;
export const DELETE = methodNotAllowed;
export const OPTIONS = methodNotAllowed;
