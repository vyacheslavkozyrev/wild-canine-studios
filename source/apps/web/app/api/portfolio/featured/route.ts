import { featuredPhotos } from "../../../../site/content";
import { contentJson, methodNotAllowed } from "../../public-endpoint";

/**
 * The best photos of the portfolio (F-06 AC-004), each field picked by name
 * so nothing else leaves the server (AC-005), read from the database (F-07
 * AC-021, AC-022).
 */
export function GET(): Promise<Response> {
  return contentJson(async () => ({
    photos: (await featuredPhotos()).map((photo) => ({
      id: photo.id,
      imagePath: photo.imagePath,
      width: photo.width,
      height: photo.height,
      description: { en: photo.description.en, es: photo.description.es },
    })),
  }));
}

export const POST = methodNotAllowed;
export const PUT = methodNotAllowed;
export const PATCH = methodNotAllowed;
export const DELETE = methodNotAllowed;
export const OPTIONS = methodNotAllowed;
