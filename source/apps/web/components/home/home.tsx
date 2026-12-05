import type { LocalizedText, Service } from "@wcs/core";
import type { PortfolioPhoto } from "@wcs/server";
import type { ReactNode } from "react";
import { HowItWorks } from "./how-it-works";
import type { HomeText } from "./home-text";
import { Intro } from "./intro";
import { OfferSlot } from "./offer-slot";
import { OurWork } from "./our-work";
import { ServicesSummary } from "./services-summary";
import { WhereWeShoot } from "./where-we-shoot";

// The home page (F-06 US-002, screens 01–03), in the order of AC-006: the
// intro, the holiday offer's place, "Our work", "Services", "How it works"
// and "Where we shoot".
export function Home({
  text,
  photos,
  services,
  areaStatement,
  offer,
}: {
  text: HomeText;
  photos: readonly PortfolioPhoto[];
  services: readonly Service[];
  /** The service area statement of the studio settings. */
  areaStatement: LocalizedText;
  offer?: ReactNode;
}) {
  return (
    <>
      <Intro headline={text.headline} intro={text.intro} />
      <OfferSlot offer={offer} />
      <OurWork photos={photos} />
      <ServicesSummary services={services} />
      <HowItWorks steps={text.steps} />
      <WhereWeShoot statement={areaStatement} />
    </>
  );
}
