/**
 * The studio's details, in one place (F-06 D8). The phone and the Instagram
 * handle are empty until the owner supplies them; pages then show labelled
 * placeholders. There is no street address field (idea decision 29).
 */
export interface StudioSettings {
  readonly name: string;
  readonly email: string;
  readonly ownerFirstName: string;
  /** The site's address, without a trailing slash (architecture decision 24). */
  readonly siteUrl: string;
  /** Empty while the owner has not supplied it. */
  readonly phone: string;
  /** The Instagram handle without `@`; empty while not supplied. */
  readonly instagramHandle: string;
}

export const STUDIO: StudioSettings = {
  name: "Wild Canine Studios",
  email: "info@wildcaninestudios.com",
  ownerFirstName: "Timofey",
  siteUrl: "https://wildcaninestudios.com",
  phone: "",
  instagramHandle: "",
};
