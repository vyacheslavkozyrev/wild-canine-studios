import { studioSettings } from "../../../site/content";
import { contentJson, methodNotAllowed } from "../public-endpoint";

/**
 * The studio settings (F-07 AC-021), each field picked by name so nothing
 * else leaves the server (AC-022).
 */
export function GET(): Promise<Response> {
  return contentJson(async () => {
    const studio = await studioSettings();
    const { serviceArea } = studio;
    return {
      name: studio.name,
      email: studio.email,
      ownerFirstName: studio.ownerFirstName,
      siteUrl: studio.siteUrl,
      phone: studio.phone,
      instagramHandle: studio.instagramHandle,
      serviceArea: {
        baseCity: serviceArea.baseCity,
        baseState: serviceArea.baseState,
        radiusMiles: serviceArea.radiusMiles,
        statement: {
          en: serviceArea.statement.en,
          es: serviceArea.statement.es,
        },
      },
    };
  });
}

export const POST = methodNotAllowed;
export const PUT = methodNotAllowed;
export const PATCH = methodNotAllowed;
export const DELETE = methodNotAllowed;
export const OPTIONS = methodNotAllowed;
