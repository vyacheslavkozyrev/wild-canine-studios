import { describe, expect, it } from "vitest";
import type { PolicyDraftInput } from "@wcs/core";
import {
  createContentChanges,
  createMemoryRepositories,
  type ContentChanges,
  type Repositories,
} from "../src/index";
import * as samples from "./contracts/samples";

const now = "2026-12-06T09:30:00.000Z";

const draft = (version: string): PolicyDraftInput => ({
  policyId: "release",
  version,
  legalReview: "pending",
  title: { en: "Release", es: "Autorización" },
  body: { en: `Text ${version}`, es: `Texto ${version}` },
});

/** A document as a change's input: without the fields the change sets. */
const without = <T extends object, K extends keyof T>(doc: T, ...keys: K[]) =>
  Object.fromEntries(
    Object.entries(doc).filter(([key]) => !keys.some((k) => k === key)),
  ) as Omit<T, K>;
const strip = <T extends { type: string; updatedAt: string }>(doc: T) =>
  without(doc, "type", "updatedAt");
const studioInput = without(samples.studioSettings, "id", "type", "updatedAt");
const pricingInput = without(
  samples.pricingSettings,
  "id",
  "type",
  "updatedAt",
);

const [service] = samples.services;
const [photo] = samples.portfolioPhotos;
const [page] = samples.pageTexts;
if (!service || !photo || !page) throw new Error("sample documents");

async function setup() {
  const repositories = createMemoryRepositories();
  await repositories.pricingSettings.put(samples.pricingSettings);
  await repositories.portfolioFilters.put(samples.portfolioFilters);
  const { policyVersions } = repositories;
  await policyVersions.createDraft(draft("v0.1"), now);
  await policyVersions.publish("release", "v0.1", "pending", now);
  await policyVersions.createDraft(draft("v0.2"), now);
  const calls: (readonly string[])[] = [];
  const changes = createContentChanges(repositories, (tags) => {
    calls.push(tags);
  });
  return { repositories, changes, calls };
}

/** Everything the store holds, to show a refused change wrote nothing. */
async function snapshot(repositories: Repositories) {
  return Promise.all([
    repositories.studioSettings.get(),
    repositories.pageTexts.list(),
    repositories.services.list(),
    repositories.pricingSettings.get(),
    repositories.portfolioPhotos.list(),
    repositories.policyVersions.list("release"),
  ]);
}

type Change = (c: ContentChanges) => Promise<{ ok: boolean }>;

const successes: readonly [string, Change, (readonly string[])[]][] = [
  [
    "studio settings",
    (c) => c.saveStudioSettings(studioInput, now),
    [["studio"]],
  ],
  ["page text", (c) => c.savePageText(strip(page), now), [[`page:${page.id}`]]],
  [
    "policy draft",
    (c) => c.createPolicyDraft({ ...draft("v0.1"), policyId: "terms" }, now),
    [],
  ],
  ["draft edit", (c) => c.editPolicyDraft(draft("v0.2"), now), []],
  [
    "policy publish",
    (c) => c.publishPolicy("release", "v0.2", "reviewed", now),
    [["policy:release"]],
  ],
  ["draft discard", (c) => c.discardPolicyDraft("release", "v0.2"), []],
  ["service", (c) => c.saveService(strip(service), now), [["catalog"]]],
  [
    "pricing settings",
    (c) => c.savePricingSettings(pricingInput, now),
    [["catalog"]],
  ],
  [
    "portfolio photo",
    (c) => c.savePortfolioPhoto(strip(photo), now),
    [["portfolio"]],
  ],
];

describe("F-07 AC-013 revalidation", () => {
  it.each(successes)(
    "F-07 AC-013 F-08 AC-036 AC-037 a saved %s revalidates exactly its tags",
    async (_name, run, tags) => {
      const { changes, calls } = await setup();
      expect(await run(changes)).toMatchObject({ ok: true });
      expect(calls).toEqual(tags);
    },
  );
});

describe("F-07 AC-012 change functions", () => {
  it("F-07 AC-012 writes the document with updatedAt set to the caller's time", async () => {
    const { changes, repositories } = await setup();
    await changes.saveStudioSettings(studioInput, now);
    expect(await repositories.studioSettings.get()).toEqual({
      ok: true,
      value: { ...samples.studioSettings, updatedAt: now },
    });
  });

  const refusals: readonly [string, Change, object][] = [
    [
      "studio settings with a street address",
      (c) =>
        c.saveStudioSettings(
          // A field the type forbids, as an untyped caller could send it.
          { ...studioInput, street: "1 Main St" } as never,
          now,
        ),
      { code: "unknown_field" },
    ],
    [
      "an empty page text",
      (c) => c.savePageText({ ...strip(page), body: { en: "", es: "x" } }, now),
      { code: "required", path: ["body", "en"] },
    ],
    [
      "a second draft of a policy",
      (c) => c.createPolicyDraft(draft("v0.3"), now),
      { code: "draft_exists" },
    ],
    [
      "an edit of a published version",
      (c) => c.editPolicyDraft(draft("v0.1"), now),
      { code: "not_a_draft" },
    ],
    [
      "a second publish of a version",
      (c) => c.publishPolicy("release", "v0.1", "reviewed", now),
      { code: "not_a_draft" },
    ],
    [
      "a publish with an unknown legal review",
      (c) => c.publishPolicy("release", "v0.2", "approved", now),
      { code: "invalid_legal_review", path: ["legalReview"] },
    ],
    [
      "a discard of a published version",
      (c) => c.discardPolicyDraft("release", "v0.1"),
      { code: "not_a_draft" },
    ],
    [
      "a discard of a missing version",
      (c) => c.discardPolicyDraft("release", "v0.9"),
      { code: "not_found" },
    ],
    [
      "a service priced below the deposit",
      (c) => c.saveService({ ...strip(service), priceCents: 1000 }, now),
      { code: "price_below_deposit", path: ["priceCents"] },
    ],
    [
      "pricing settings with a fractional deposit",
      (c) =>
        c.savePricingSettings({ ...pricingInput, depositCents: 20.5 }, now),
      { path: ["depositCents"] },
    ],
    [
      "a photo with no filter",
      (c) => c.savePortfolioPhoto({ ...strip(photo), filters: [] }, now),
      { path: ["filters"] },
    ],
  ];

  it.each(refusals)(
    "F-07 AC-012 F-08 AC-036 AC-041 refuses %s, writes nothing and revalidates nothing",
    async (_name, run, error) => {
      const { changes, repositories, calls } = await setup();
      const before = await snapshot(repositories);
      expect(await run(changes)).toMatchObject({ ok: false, error });
      expect(await snapshot(repositories)).toEqual(before);
      expect(calls).toEqual([]);
    },
  );

  it("F-07 AC-012 refuses a service while no pricing settings exist", async () => {
    const repositories = createMemoryRepositories();
    const changes = createContentChanges(repositories, () => {
      throw new Error("no revalidation expected");
    });
    expect(await changes.saveService(strip(service), now)).toEqual({
      ok: false,
      error: { code: "not_found" },
    });
    expect(await repositories.services.list()).toEqual({ ok: true, value: [] });
  });

  it("F-07 AC-012 a repository that throws is unavailable, with no revalidation", async () => {
    const repositories = createMemoryRepositories();
    const down = {
      get: () => Promise.reject(new Error("down")),
      put: () => Promise.reject(new Error("down")),
    };
    const failing: Repositories = {
      ...repositories,
      studioSettings: down,
      pricingSettings: down,
    };
    const calls: unknown[] = [];
    const changes = createContentChanges(failing, (tags) => {
      calls.push(tags);
    });
    expect(await changes.saveStudioSettings(studioInput, now)).toEqual({
      ok: false,
      error: { code: "unavailable", documentType: "studioSettings" },
    });
    expect(await changes.saveService(strip(service), now)).toEqual({
      ok: false,
      error: { code: "unavailable", documentType: "service" },
    });
    expect(calls).toEqual([]);
  });
});

describe("F-08 AC-037 AC-041 publish with the chosen legal review", () => {
  it.each(["pending", "reviewed"] as const)(
    "F-08 AC-041 stores %s on the published version and retires the previous one",
    async (legalReview) => {
      const { changes, repositories } = await setup();
      const result = await changes.publishPolicy(
        "release",
        "v0.2",
        legalReview,
        now,
      );
      expect(result).toMatchObject({
        ok: true,
        value: {
          published: { version: "v0.2", status: "published", legalReview },
          retired: { version: "v0.1", status: "retired" },
        },
      });
      const stored = await repositories.policyVersions.get("release", "v0.2");
      expect(stored).toMatchObject({
        ok: true,
        value: { status: "published", legalReview, publishedAt: now },
      });
    },
  );
});

describe("F-08 AC-036 AC-041 discard a draft", () => {
  it("F-08 AC-036 deletes the draft, keeps the other versions and revalidates nothing", async () => {
    const { changes, repositories, calls } = await setup();
    const result = await changes.discardPolicyDraft("release", "v0.2");
    expect(result).toMatchObject({
      ok: true,
      value: { version: "v0.2", status: "draft" },
    });
    expect(await repositories.policyVersions.get("release", "v0.2")).toEqual({
      ok: true,
      value: null,
    });
    const versions = await repositories.policyVersions.list("release");
    expect(versions.ok && versions.value.map((v) => v.version)).toEqual([
      "v0.1",
    ]);
    expect(calls).toEqual([]);
  });

  it("F-08 AC-041 a repository that throws on delete is unavailable", async () => {
    const repositories = createMemoryRepositories();
    const failing: Repositories = {
      ...repositories,
      policyVersions: {
        ...repositories.policyVersions,
        deleteDraft: () => Promise.reject(new Error("down")),
      },
    };
    const changes = createContentChanges(failing, () => {
      throw new Error("no revalidation expected");
    });
    expect(await changes.discardPolicyDraft("release", "v0.2")).toEqual({
      ok: false,
      error: { code: "unavailable", documentType: "policyVersion" },
    });
  });
});
