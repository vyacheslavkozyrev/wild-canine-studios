/**
 * The links of the studio's phone and Instagram handle (F-06 D8, screen 10):
 * the phone as a `tel:` link of its digits, the handle as a link to the
 * Instagram profile. Both values come from the studio settings in the database.
 */
export function phoneHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

export function instagramHref(handle: string): string {
  return `https://www.instagram.com/${encodeURIComponent(handle)}/`;
}
