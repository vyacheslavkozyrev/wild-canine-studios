import { randomUUID } from "node:crypto";
import { describe } from "vitest";
import { repositoriesFromEnv, type Repositories } from "../../src/index";
import {
  bookingContract,
  emailTemplateContract,
  holidayDateContract,
  holidayDateVersionContract,
  pageTextContract,
  payoutContract,
  portfolioPhotoContract,
  pricingSettingsContract,
  referralShareContract,
  referrerContract,
  serviceContract,
  studioSettingsContract,
} from "../contracts/document-repositories";
import {
  releaseContract,
  signatureRequestContract,
} from "../contracts/release-repositories";
import { galleryContract } from "../contracts/gallery-repositories";
import { reviewContract } from "../review-repository.contract";
import { photoContract } from "../contracts/photo-repositories";
import { paymentContract } from "../contracts/payment-repositories";
import { policyVersionContract } from "../contracts/policy-versions";
import { emulatorOnly } from "./emulator-only";

// The AC-006 contract suites against the Cosmos DB repositories and the local
// emulator (F-07 AC-010, a device check): `npm run test:cosmos -w @wcs/server`
// with the emulator running and `COSMOS_ENDPOINT` and `COSMOS_KEY` in
// `apps/web/.env.local`. Each suite needs an empty store, so every repository
// gets a database of its own; the emulator keeps none of them once it stops.

const run = randomUUID().slice(0, 8);
let databases = 0;

async function fresh(): Promise<Repositories> {
  databases += 1;
  const built = repositoriesFromEnv(
    emulatorOnly({
      ...process.env,
      COSMOS_DATABASE: `contract-${run}-${databases}`,
    }),
  );
  await built.ensureContainers();
  return built.repositories;
}

describe("F-07 AC-010 Cosmos DB repositories on the emulator", () => {
  studioSettingsContract(async () => (await fresh()).studioSettings);
  pageTextContract(async () => (await fresh()).pageTexts);
  serviceContract(async () => (await fresh()).services);
  pricingSettingsContract(async () => (await fresh()).pricingSettings);
  portfolioPhotoContract(async () => (await fresh()).portfolioPhotos);
  policyVersionContract(async () => (await fresh()).policyVersions);
  holidayDateContract(async () => (await fresh()).holidayDates);
  holidayDateVersionContract(async () => (await fresh()).holidayDates);
  bookingContract(async () => (await fresh()).bookings);
  releaseContract(async () => (await fresh()).releases);
  signatureRequestContract(async () => (await fresh()).signatureRequests);
  paymentContract(async () => (await fresh()).payments);
  photoContract(async () => (await fresh()).photos);
  galleryContract(async () => (await fresh()).galleries);
  reviewContract(async () => (await fresh()).reviews);
  emailTemplateContract(async () => (await fresh()).emailTemplates);
  referrerContract(async () => (await fresh()).referrers);
  referralShareContract(async () => (await fresh()).referralShares);
  payoutContract(async () => (await fresh()).payouts);
});
