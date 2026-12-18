import { CosmosClient } from "@azure/cosmos";
import { AzureCliCredential, ManagedIdentityCredential } from "@azure/identity";
import type { Repositories } from "../types.js";
import {
  createCosmosBookingRepository,
  createCosmosEmailTemplateRepository,
  createCosmosHolidayDateRepository,
  createCosmosPageTextRepository,
  createCosmosPayoutRepository,
  createCosmosPortfolioFilterListRepository,
  createCosmosPortfolioPhotoRepository,
  createCosmosPricingSettingsRepository,
  createCosmosReferralShareRepository,
  createCosmosReferrerRepository,
  createCosmosPaymentRepository,
  createCosmosReleaseRepository,
  createCosmosServiceRepository,
  createCosmosSignatureRequestRepository,
  createCosmosStudioSettingsRepository,
} from "./documents.js";
import { createCosmosGalleryRepository } from "./galleries.js";
import { createCosmosOrderRepository } from "./orders.js";
import { createCosmosPhotoRepository } from "./photos.js";
import { createCosmosPolicyVersionRepository } from "./policy-versions.js";
import { createCosmosReviewRepository } from "./reviews.js";
import { createReferredBookingReader } from "../referred-bookings.js";
import { COSMOS_CONTAINERS, cosmosDatabase } from "./sdk.js";

// The one place that builds the repositories from the environment (F-07
// AC-009, D1): Cosmos DB with the app's managed identity in Azure, and with a
// key only for the local emulator. An operator seeding the develop database
// from a laptop opts in with `COSMOS_AUTH=azure-cli` (their `az login` and a
// data role on the account, infra/README.md). An error names the variable,
// never a value.

export type Environment = Readonly<Record<string, string | undefined>>;

/** How the client signs in: the managed identity, the Azure CLI sign-in, or the emulator's key. */
export type CosmosAuth =
  | { readonly kind: "managedIdentity"; readonly clientId: string }
  | { readonly kind: "azureCli" }
  | { readonly kind: "emulatorKey"; readonly key: string };

/** The value of `COSMOS_AUTH` that selects the Azure CLI sign-in. */
const AZURE_CLI = "azure-cli";

export interface CosmosSettings {
  readonly endpoint: string;
  /** The endpoint's host, safe to print. */
  readonly host: string;
  readonly database: string;
  readonly auth: CosmosAuth;
}

const EMULATOR_HOSTS = ["localhost", "127.0.0.1"];

/** An empty value, as `.env.example` holds, counts as missing. */
function read(env: Environment, name: string): string | undefined {
  const value = env[name]?.trim();
  return value === undefined || value === "" ? undefined : value;
}

function required(env: Environment, name: string): string {
  const value = read(env, name);
  if (value === undefined) throw new Error(`${name} is not set`);
  return value;
}

/** Reads and checks the Cosmos DB settings; throws an error naming the variable. */
export function cosmosSettingsFromEnv(env: Environment): CosmosSettings {
  const endpoint = required(env, "COSMOS_ENDPOINT");
  const database = required(env, "COSMOS_DATABASE");
  let host: string;
  try {
    host = new URL(endpoint).hostname;
  } catch {
    throw new Error("COSMOS_ENDPOINT is not a URL");
  }
  const key = read(env, "COSMOS_KEY");
  const auth = read(env, "COSMOS_AUTH");
  if (key !== undefined && auth !== undefined) {
    throw new Error("COSMOS_AUTH and COSMOS_KEY cannot both be set");
  }
  if (key !== undefined) {
    if (!EMULATOR_HOSTS.includes(host)) {
      throw new Error(
        "COSMOS_KEY is accepted only for the local emulator (localhost or 127.0.0.1)",
      );
    }
    return { endpoint, host, database, auth: { kind: "emulatorKey", key } };
  }
  if (auth !== undefined) {
    if (auth !== AZURE_CLI) {
      throw new Error(`COSMOS_AUTH accepts only ${AZURE_CLI}`);
    }
    return { endpoint, host, database, auth: { kind: "azureCli" } };
  }
  const clientId = required(env, "AZURE_CLIENT_ID");
  return {
    endpoint,
    host,
    database,
    auth: { kind: "managedIdentity", clientId },
  };
}

export interface CosmosRepositories {
  readonly repositories: Repositories;
  /** The endpoint's host, safe to print. */
  readonly host: string;
  /** Creates the database and the seven containers of F-33 D1 if missing, with no throughput of their own. */
  ensureContainers(): Promise<void>;
}

/** Builds the Cosmos DB repositories from the environment; no request is made yet. */
export function repositoriesFromEnv(env: Environment): CosmosRepositories {
  const { endpoint, host, database, auth } = cosmosSettingsFromEnv(env);
  const client =
    auth.kind === "emulatorKey"
      ? new CosmosClient({
          endpoint,
          key: auth.key,
          // The emulator in Docker may advertise an address the host cannot reach.
          connectionPolicy: { enableEndpointDiscovery: false },
        })
      : new CosmosClient({
          endpoint,
          aadCredentials:
            auth.kind === "azureCli"
              ? new AzureCliCredential()
              : new ManagedIdentityCredential({ clientId: auth.clientId }),
        });
  const db = cosmosDatabase(client.database(database));
  const bookings = createCosmosBookingRepository(db);
  const orders = createCosmosOrderRepository(db);
  return {
    host,
    repositories: {
      studioSettings: createCosmosStudioSettingsRepository(db),
      pageTexts: createCosmosPageTextRepository(db),
      services: createCosmosServiceRepository(db),
      pricingSettings: createCosmosPricingSettingsRepository(db),
      portfolioPhotos: createCosmosPortfolioPhotoRepository(db),
      portfolioFilters: createCosmosPortfolioFilterListRepository(db),
      policyVersions: createCosmosPolicyVersionRepository(db),
      holidayDates: createCosmosHolidayDateRepository(db),
      referrers: createCosmosReferrerRepository(db),
      referralShares: createCosmosReferralShareRepository(db),
      payouts: createCosmosPayoutRepository(db),
      bookings,
      releases: createCosmosReleaseRepository(db),
      signatureRequests: createCosmosSignatureRequestRepository(db),
      payments: createCosmosPaymentRepository(db),
      photos: createCosmosPhotoRepository(db),
      galleries: createCosmosGalleryRepository(db),
      orders,
      reviews: createCosmosReviewRepository(db),
      referredBookings: createReferredBookingReader(bookings, orders),
      emailTemplates: createCosmosEmailTemplateRepository(db),
    },
    ensureContainers: async () => {
      const created = await client.databases.createIfNotExists({
        id: database,
      });
      for (const { id, partitionKey } of Object.values(COSMOS_CONTAINERS)) {
        await created.database.containers.createIfNotExists({
          id,
          partitionKey: { paths: [partitionKey] },
        });
      }
    },
  };
}
