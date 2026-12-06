import type { DocumentTime } from "@wcs/core";
import { createContentChanges } from "../content/change";
import {
  repositoriesFromEnv,
  type CosmosRepositories,
  type Environment,
} from "../repositories/cosmos/factory";
import type {
  DocumentType,
  Found,
  PolicyChangeResult,
  Repositories,
  RepositoryResult,
} from "../repositories/types";
import { launchDocuments } from "./launch";

// The seed script (F-07 AC-023, AC-024, AC-026; D3): writes each launch
// document through the change functions only when it is missing, so the
// photographer's edits are kept and a second run creates nothing. It reports
// counts per document type, never a key or a document's content.

export interface SeedCount {
  created: number;
  kept: number;
}

export type SeedReport = Readonly<Record<DocumentType, SeedCount>>;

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

/** Creates every missing launch document; `now` stamps all but the policies. */
export async function seedContent(
  repositories: Repositories,
  now: DocumentTime,
): Promise<SeedReport> {
  const launch = launchDocuments(now);
  // A seed revalidates nothing: no page is cached from an empty store.
  const changes = createContentChanges(repositories, () => {});
  const report: Record<DocumentType, SeedCount> = {
    studioSettings: { created: 0, kept: 0 },
    pageText: { created: 0, kept: 0 },
    policyVersion: { created: 0, kept: 0 },
    pricingSettings: { created: 0, kept: 0 },
    service: { created: 0, kept: 0 },
    portfolioPhoto: { created: 0, kept: 0 },
  };

  async function seed(
    documentType: DocumentType,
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
  for (const photo of launch.portfolioPhotos) {
    await seed(
      "portfolioPhoto",
      photo.id,
      isFound(await repositories.portfolioPhotos.get(photo.id)),
      () => changes.savePortfolioPhoto(photo, now),
    );
  }
  return report;
}

export interface SeedRun {
  readonly env: Environment;
  readonly now: DocumentTime;
  readonly print: (line: string) => void;
  /** Builds the repositories; the Cosmos DB factory unless a test gives one. */
  readonly connect?: (env: Environment) => CosmosRepositories;
}

/** Connects, creates the containers if missing, seeds and prints the counts. */
export async function runSeed({
  env,
  now,
  print,
  connect = repositoriesFromEnv,
}: SeedRun): Promise<SeedReport> {
  const { host, repositories, ensureContainers } = connect(env);
  print(`Seeding the launch content at ${host}`);
  await ensureContainers();
  const report = await seedContent(repositories, now);
  for (const [documentType, { created, kept }] of Object.entries(report)) {
    print(`${documentType}: ${created} created, ${kept} kept`);
  }
  return report;
}
