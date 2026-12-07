import type { Id, ReleaseChoices } from "@wcs/core";

// Where the release choice of a session is read from (F-10 D5). The booking
// feature (F-15) will provide the real reader; until then F-10 ships
// `noReleaseReader`, which finds no booking.

export interface ReleaseChoiceReader {
  /** The release choices of a booking, or `undefined` when it isn't found. */
  releaseChoices(bookingId: Id): Promise<ReleaseChoices | undefined>;
}

export const noReleaseReader: ReleaseChoiceReader = {
  releaseChoices: async () => undefined,
};
