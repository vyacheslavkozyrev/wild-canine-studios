import type { ReactNode } from "react";
import { HowItWorks } from "./how-it-works";
import type { HomeText } from "./home-text";
import { Intro } from "./intro";
import { OfferSlot } from "./offer-slot";
import { WhereWeShoot } from "./where-we-shoot";

// The home page (F-06 US-002, screens 01–03), in the order of AC-006: the
// intro, the holiday offer's place, "How it works" and "Where we shoot".
export function Home({ text, offer }: { text: HomeText; offer?: ReactNode }) {
  return (
    <>
      <Intro headline={text.headline} intro={text.intro} />
      <OfferSlot offer={offer} />
      <HowItWorks steps={text.steps} />
      <WhereWeShoot />
    </>
  );
}
