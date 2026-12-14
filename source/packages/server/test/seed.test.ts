import { describe, expect, it } from "vitest";
import {
  createMemoryImageStore,
  createMemoryRepositories,
  type Repositories,
} from "../src/index";
import { launchEmailTemplates } from "../src/seed/email-templates";
import { launchDocuments } from "../src/seed/launch";
import { readPhotoAsset as readAsset } from "../src/seed/photo-assets";
import { runSeed, seedContent } from "../src/seed/seed";

const now = "2026-12-06T09:30:00.000Z";
const later = "2026-12-07T08:00:00.000Z";
const launch = launchDocuments(now);
// Stands in for a key, so the test can check the output never repeats it.
const STAND_IN = "stand-in-value-not-a-key";

const allCreated = {
  studioSettings: { created: 1, kept: 0 },
  pageText: { created: 7, kept: 0 },
  policyVersion: { created: 8, kept: 0 },
  pricingSettings: { created: 1, kept: 0 },
  service: { created: launch.services.length, kept: 0 },
  portfolioFilters: { created: 1, kept: 0 },
  portfolioPhoto: { created: 6, kept: 0 },
  emailTemplate: { created: launchEmailTemplates().length, kept: 0 },
};

async function contents(repositories: Repositories) {
  const policies = await Promise.all(
    launch.policyVersions.map((p) =>
      repositories.policyVersions.list(p.policyId),
    ),
  );
  return {
    studioSettings: await repositories.studioSettings.get(),
    pageTexts: await repositories.pageTexts.list(),
    pricingSettings: await repositories.pricingSettings.get(),
    services: await repositories.services.list(),
    portfolioFilters: await repositories.portfolioFilters.get(),
    portfolioPhotos: await repositories.portfolioPhotos.list(),
    policies: policies.map((list) => (list.ok ? list.value : list)),
  };
}

describe("F-07 AC-023 the seed writes the launch content", () => {
  it("F-07 AC-023 fills an empty store with every launch document", async () => {
    const repositories = createMemoryRepositories();
    expect(await seedContent(repositories, now)).toEqual(allCreated);
    expect(await contents(repositories)).toEqual({
      studioSettings: { ok: true, value: launch.studioSettings },
      pageTexts: { ok: true, value: launch.pageTexts },
      pricingSettings: { ok: true, value: launch.pricingSettings },
      services: { ok: true, value: launch.services },
      portfolioFilters: { ok: true, value: launch.portfolioFilters },
      portfolioPhotos: { ok: true, value: launch.portfolioPhotos },
      // Published v0.1, pending legal review, with the files' dates.
      policies: launch.policyVersions.map((policy) => [policy]),
    });
  });

  it("F-07 AC-023 stops naming the document type and code when the database does not answer", async () => {
    const repositories = createMemoryRepositories();
    await seedContent(repositories, now);
    const failing: Repositories = {
      ...repositories,
      pageTexts: {
        ...repositories.pageTexts,
        get: async () => ({
          ok: false,
          error: { code: "unavailable", documentType: "pageText" },
        }),
      },
    };
    await expect(seedContent(failing, later)).rejects.toThrow(
      'seed of pageText "home" failed: unavailable',
    );
  });
});

describe("F-07 AC-024 the seed creates only missing documents", () => {
  it("F-07 AC-024 keeps a changed phone, an edited FAQ and a drafted policy", async () => {
    const repositories = createMemoryRepositories();
    const studio = { ...launch.studioSettings, phone: "(847) 555-0199" };
    const faq = launch.pageTexts.find((page) => page.id === "faq");
    if (!faq) throw new Error("launch FAQ");
    const editedFaq = { ...faq, body: { en: "Edited", es: "Editado" } };
    await repositories.studioSettings.put(studio);
    await repositories.pageTexts.put(editedFaq);
    const [release] = launch.policyVersions;
    if (!release) throw new Error("launch policy");
    const { policyId, version, legalReview, title, body } = release;
    await repositories.policyVersions.createDraft(
      { policyId, version, legalReview, title, body },
      now,
    );

    const report = await seedContent(repositories, later);

    expect(report).toEqual({
      ...allCreated,
      studioSettings: { created: 0, kept: 1 },
      pageText: { created: 6, kept: 1 },
      policyVersion: { created: 7, kept: 1 },
    });
    const after = await contents(repositories);
    expect(after.studioSettings).toEqual({ ok: true, value: studio });
    expect(await repositories.pageTexts.get("faq")).toEqual({
      ok: true,
      value: editedFaq,
    });
    expect(after.policies[0]).toMatchObject([{ status: "draft" }]);
  });

  it("F-07 AC-024 creates nothing on a second run", async () => {
    const repositories = createMemoryRepositories();
    await seedContent(repositories, now);
    const before = await contents(repositories);
    const report = await seedContent(repositories, later);
    expect(Object.values(report).every(({ created }) => created === 0)).toBe(
      true,
    );
    expect(report.pageText).toEqual({ created: 0, kept: 7 });
    expect(await contents(repositories)).toEqual(before);
  });
});

describe("F-31 AC-004 the seed writes the launch filter list once", () => {
  it("F-31 AC-004 creates the list on an empty store before the photos, which keep Dogs", async () => {
    const repositories = createMemoryRepositories();
    const report = await seedContent(repositories, now);
    expect(report.portfolioFilters).toEqual({ created: 1, kept: 0 });
    expect(await repositories.portfolioFilters.get()).toEqual({
      ok: true,
      value: launch.portfolioFilters,
    });
    expect(
      launch.portfolioFilters.filters.map((f) => [f.key, f.name.en, f.name.es]),
    ).toEqual([
      ["dogs", "Dogs", "Perros"],
      ["pets-with-people", "Pets with People", "Mascotas con personas"],
      ["holiday", "Holiday", "Fiestas"],
      ["gotcha-day", "Gotcha Day", "Día de adopción"],
    ]);
    const photos = await repositories.portfolioPhotos.list();
    if (!photos.ok) throw new Error("photos");
    expect(photos.value).toHaveLength(6);
    expect(photos.value.every((photo) => photo.filters.join() === "dogs")).toBe(
      true,
    );
  });

  it("F-31 AC-004 never overwrites a list the photographer changed", async () => {
    const repositories = createMemoryRepositories();
    await seedContent(repositories, now);
    const changed = {
      ...launch.portfolioFilters,
      updatedAt: later,
    };
    await repositories.portfolioFilters.put(changed);
    const report = await seedContent(repositories, later);
    expect(report.portfolioFilters).toEqual({ created: 0, kept: 1 });
    expect(await repositories.portfolioFilters.get()).toEqual({
      ok: true,
      value: changed,
    });
  });

  it("F-31 AC-004 changes nothing on a rerun", async () => {
    const repositories = createMemoryRepositories();
    await seedContent(repositories, now);
    const before = await repositories.portfolioFilters.get();
    const report = await seedContent(repositories, later);
    expect(report.portfolioFilters).toEqual({ created: 0, kept: 1 });
    expect(await repositories.portfolioFilters.get()).toEqual(before);
  });
});

describe("F-07 AC-026 the seed run prints the host and counts only", () => {
  const env = {
    COSMOS_ENDPOINT: "http://localhost:8081",
    COSMOS_DATABASE: "wcs",
    COSMOS_KEY: STAND_IN,
  };

  it("F-07 AC-026 ensures the containers, seeds and prints no key or content", async () => {
    const steps: string[] = [];
    const lines: string[] = [];
    const repositories = createMemoryRepositories();
    await runSeed({
      env,
      now,
      print: (line) => lines.push(line),
      images: createMemoryImageStore(),
      readAsset,
      connect: (given) => {
        expect(given).toBe(env);
        return {
          host: "localhost",
          repositories,
          ensureContainers: async () => {
            steps.push("containers");
          },
        };
      },
    });
    expect(steps).toEqual(["containers"]);
    expect(lines).toEqual([
      "Seeding the launch content at localhost",
      "studioSettings: 1 created, 0 kept",
      "pageText: 7 created, 0 kept",
      "policyVersion: 8 created, 0 kept",
      "pricingSettings: 1 created, 0 kept",
      `service: ${launch.services.length} created, 0 kept`,
      "portfolioFilters: 1 created, 0 kept",
      "portfolioPhoto: 6 created, 0 kept",
      `emailTemplate: ${launchEmailTemplates().length} created, 0 kept`,
    ]);
    const output = lines.join("\n");
    const { email, ownerFirstName, siteUrl } = launch.studioSettings;
    for (const secret of [STAND_IN, email, ownerFirstName, siteUrl]) {
      expect(output).not.toContain(secret);
    }
  });

  it("F-07 AC-026 stops naming COSMOS_ENDPOINT when it is not set", async () => {
    const lines: string[] = [];
    await expect(
      runSeed({
        env: { ...env, COSMOS_ENDPOINT: undefined },
        now,
        print: (line) => lines.push(line),
        readAsset,
      }),
    ).rejects.toThrow("COSMOS_ENDPOINT is not set");
    expect(lines).toEqual([]);
  });
});
