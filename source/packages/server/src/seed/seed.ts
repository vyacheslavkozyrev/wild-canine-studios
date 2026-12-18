import { buildEmailTemplateDocument, type DocumentTime } from "@wcs/core";
import { createContentChanges } from "../content/change.js";
import {
  repositoriesFromEnv,
  type CosmosRepositories,
  type Environment,
} from "../repositories/cosmos/factory.js";
import type {
  DocumentType,
  Found,
  PolicyChangeResult,
  Repositories,
  RepositoryResult,
} from "../repositories/types.js";
import { launchEmailTemplates } from "./email-templates.js";
import { launchDocuments } from "./launch.js";
import {
  createPortfolioImageStore,
  type PortfolioImageStore,
} from "../portfolio/image-store.js";
import { processPhoto } from "../portfolio/process-photo.js";

// The seed script (F-07 AC-023, AC-024, AC-026; D3): writes each launch
// document through the change functions only when it is missing, so the
// photographer's edits are kept and a second run creates nothing. It reports
// counts per document type, never a key or a document's content.

export interface SeedCount {
  created: number;
  kept: number;
}

/**
 * The seed writes no holiday dates (the photographer adds them, F-12) and no
 * referral documents (the photographer adds referrers, F-13). The email
 * templates are seeded from F-09 (D3).
 */
type SeededType = Exclude<
  DocumentType,
  | "holidayDate"
  | "referrer"
  | "referralShare"
  | "payout"
  | "referredBooking"
  | "booking"
  | "release"
  | "signatureRequest"
  | "payment"
  | "photo"
  | "gallery"
  | "order"
  | "review"
>;

export type SeedReport = Readonly<Record<SeededType, SeedCount>>;

/** Fails naming the document type, its id and the code, never its content. */
function check<T>(
  result: PolicyChangeResult<T>,
  documentType: DocumentType,
  id: string,
): asserts result is { readonly ok: true; readonly value: T } {
  if (!result.ok) {
    throw new Error(
      `seed of ${documentType} "${id}" failed: ${result.error.code}`,
    );
  }
}

const isFound = (found: Found<unknown>): RepositoryResult<boolean> =>
  found.ok ? { ok: true, value: found.value !== null } : found;

/** Where the seed gets the launch photo files: the store and the asset reader. */
export interface SeedImages {
  readonly store: PortfolioImageStore;
  /** The original bytes of a launch photo, by its id. */
  readonly readAsset: (id: string) => Promise<Uint8Array>;
}

/**
 * Creates every missing launch document; `now` stamps all but the policies.
 * With an image store, a missing launch photo's two files are made from its
 * seed asset and stored before its record; files already there are kept
 * (F-10 AC-034). Without one only the records are made.
 */
export async function seedContent(
  repositories: Repositories,
  now: DocumentTime,
  images?: SeedImages,
): Promise<SeedReport> {
  const launch = launchDocuments(now);
  // A seed revalidates nothing: no page is cached from an empty store.
  const changes = createContentChanges(repositories, () => {});
  const report: Record<SeededType, SeedCount> = {
    studioSettings: { created: 0, kept: 0 },
    pageText: { created: 0, kept: 0 },
    policyVersion: { created: 0, kept: 0 },
    pricingSettings: { created: 0, kept: 0 },
    service: { created: 0, kept: 0 },
    portfolioFilters: { created: 0, kept: 0 },
    portfolioPhoto: { created: 0, kept: 0 },
    emailTemplate: { created: 0, kept: 0 },
  };

  async function seed(
    documentType: SeededType,
    id: string,
    present: RepositoryResult<boolean>,
    create: () => Promise<PolicyChangeResult<unknown>>,
  ) {
    check(present, documentType, id);
    if (present.value) {
      report[documentType].kept += 1;
      return;
    }
    check(await create(), documentType, id);
    report[documentType].created += 1;
  }

  await seed(
    "studioSettings",
    launch.studioSettings.id,
    isFound(await repositories.studioSettings.get()),
    () => changes.saveStudioSettings(launch.studioSettings, now),
  );
  for (const page of launch.pageTexts) {
    await seed(
      "pageText",
      page.id,
      isFound(await repositories.pageTexts.get(page.id)),
      () => changes.savePageText(page, now),
    );
  }
  for (const policy of launch.policyVersions) {
    const versions = await repositories.policyVersions.list(policy.policyId);
    // Any version of the policy, in any status, keeps it as it is.
    const present: RepositoryResult<boolean> = versions.ok
      ? { ok: true, value: versions.value.length > 0 }
      : versions;
    const { policyId, version, legalReview, title, body } = policy;
    await seed("policyVersion", policyId, present, async () => {
      const draft = await changes.createPolicyDraft(
        { policyId, version, legalReview, title, body },
        policy.updatedAt,
      );
      if (!draft.ok) return draft;
      return changes.publishPolicy(
        policyId,
        version,
        legalReview,
        policy.publishedAt ?? now,
      );
    });
  }
  // Before the services: a service is checked against the pricing settings.
  await seed(
    "pricingSettings",
    launch.pricingSettings.id,
    isFound(await repositories.pricingSettings.get()),
    () => changes.savePricingSettings(launch.pricingSettings, now),
  );
  for (const service of launch.services) {
    await seed(
      "service",
      service.id,
      isFound(await repositories.services.get(service.id)),
      () => changes.saveService(service, now),
    );
  }
  // Before the photos: a photo is checked against the stored filter list.
  const list = await repositories.portfolioFilters.get();
  await seed(
    "portfolioFilters",
    launch.portfolioFilters.id,
    list.ok ? { ok: true, value: list.value !== null } : list,
    () => repositories.portfolioFilters.put(launch.portfolioFilters),
  );
  for (const photo of launch.portfolioPhotos) {
    await seed(
      "portfolioPhoto",
      photo.id,
      isFound(await repositories.portfolioPhotos.get(photo.id)),
      async () => {
        if (images !== undefined) {
          await seedPhotoFiles(images, photo.id, photo.imageVersion);
        }
        return changes.savePortfolioPhoto(photo, now);
      },
    );
  }
  // Each template only when its key has none: an edited text is kept.
  for (const input of launchEmailTemplates()) {
    await seed(
      "emailTemplate",
      input.key,
      isFound(await repositories.emailTemplates.get(input.key)),
      async () => {
        const document = buildEmailTemplateDocument(input, new Date(now));
        if (!document.ok) return document;
        return repositories.emailTemplates.put(document.value);
      },
    );
  }
  return report;
}

/** Stores a launch photo's files unless they are already there. */
async function seedPhotoFiles(
  { store, readAsset }: SeedImages,
  id: string,
  version: string,
): Promise<void> {
  const key = { id, version };
  const there = await store.read(key, "web");
  if (there.ok) return;
  if (there.error.code !== "not_found") {
    throw new Error(`seed of portfolioPhoto "${id}" failed: unavailable`);
  }
  const processed = await processPhoto(await readAsset(id));
  if (!processed.ok) {
    throw new Error(
      `seed of portfolioPhoto "${id}" failed: ${processed.error.code}`,
    );
  }
  const saved = await store.save(key, {
    web: processed.value.web.bytes,
    thumb: processed.value.thumb.bytes,
  });
  if (!saved.ok) {
    throw new Error(
      `seed of portfolioPhoto "${id}" failed: ${saved.error.code}`,
    );
  }
}

export interface SeedRun {
  readonly env: Environment;
  readonly now: DocumentTime;
  readonly print: (line: string) => void;
  /** The image store; built from the environment unless a test gives one. */
  readonly images?: PortfolioImageStore;
  /** Reads a launch photo's seed asset. */
  readonly readAsset: SeedImages["readAsset"];
  /** Builds the repositories; the Cosmos DB factory unless a test gives one. */
  readonly connect?: (env: Environment) => CosmosRepositories;
}

/** Connects, creates the containers if missing, seeds and prints the counts. */
export async function runSeed({
  env,
  now,
  print,
  images,
  readAsset,
  connect = repositoriesFromEnv,
}: SeedRun): Promise<SeedReport> {
  const { host, repositories, ensureContainers } = connect(env);
  print(`Seeding the launch content at ${host}`);
  await ensureContainers();
  const store = images ?? (await createPortfolioImageStore(env));
  const report = await seedContent(repositories, now, { store, readAsset });
  for (const [documentType, { created, kept }] of Object.entries(report)) {
    print(`${documentType}: ${created} created, ${kept} kept`);
  }
  return report;
}
