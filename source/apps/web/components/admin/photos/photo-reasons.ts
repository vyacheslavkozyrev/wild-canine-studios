import type { PhotoRowReason } from "@wcs/server";
import type { adminTranslator } from "../../../i18n/admin";

/** The text of the reason a photo failed, from the code `sessionPhotos` returns
 * (F-17 AC-006, AC-032); the list of T017 shows it. */
export function photoReasonText(
  t: ReturnType<typeof adminTranslator>,
  reason: PhotoRowReason,
): string {
  return t(`Photos.reason.${reason}`);
}
