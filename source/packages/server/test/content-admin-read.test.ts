import { describe, expect, it } from "vitest";
import {
  PAGE_TEXT_IDS,
  POLICY_IDS,
  type PolicyDraftInput,
  type PolicyId,
  type PolicyVersionDocument,
} from "@wcs/core";
import {
  createAdminContentReader,
  createContentReader,
  createMemoryRepositories,
  type AdminContentReader,
  type DocumentType,
  type Repositories,
} from "../src/index";
import * as samples from "./contracts/samples";

const now = "2026-12-06T12:00:00.000Z";

const draft = (policyId: PolicyId, version: string): PolicyDraftInput => ({
  policyId,
  version,
  legalReview: "pending",
  title: { en: "Policy", es: "Política" },
  body: { en: `Text ${version}`, es: `Texto ${version}` },
});

/**
 * Every policy published at v0.1; release also has v0.2 published (v0.1
 * retired) and a draft v0.3; terms has only a draft. Every page text stored.
 */
async function filledRepositories(): Promise<Repositories> {
  const repositories = createMemoryRepositories();
  const { policyVersions } = repositories;
  for (const policyId of POLICY_IDS) {
    await policyVersions.createDraft(draft(policyId, "v0.1"), now);
    if (policyId !== "terms") {
      await policyVersions.publish(policyId, "v0.1", "pending", now);
    }
  }
  await policyVersions.createDraft(draft("release", "v0.2"), now);
  await policyVersions.publish("release", "v0.2", "reviewed", now);
  await policyVersions.createDraft(draft("release", "v0.3"), now);
  for (const page of samples.pageTexts) await repositories.pageTexts.put(page);
  return repositories;
}

/** Repositories whose every call gives the same answer. */
function brokenRepositories(answer: () => Promise<never>): Repositories {
  const singleton = { get: answer, put: answer };
  const collection = { get: answer, list: answer, put: answer };
  return {
    studioSettings: singleton,
    pageTexts: collection,
    services: { ...collection, replaceAll: answer },
    pricingSettings: singleton,
    portfolioPhotos: { ...collection, delete: answer },
    portfolioFilters: singleton,
    policyVersions: {
      list: answer,
      get: answer,
      createDraft: answer,
      replaceDraft: answer,
      publish: answer,
      deleteDraft: answer,
    },
    holidayDates: { ...collection, delete: answer, putIfVersion: answer },
    referrers: collection,
    referralShares: { list: answer, listByReferrer: answer, append: answer },
    payouts: { list: answer, listByReferrer: answer, append: answer },
    bookings: {
      get: answer,
      put: answer,
      putIfStatus: answer,
      getByPayTokenHash: answer,
      delete: answer,
      list: answer,
      listRecentByFingerprint: answer,
      listByReferrer: answer,
    },
    releases: {
      get: answer,
      put: answer,
      delete: answer,
      list: answer,
      listByBooking: answer,
      markCopySent: answer,
    },
    signatureRequests: {
      get: answer,
      getByTokenHash: answer,
      put: answer,
      putIfPending: answer,
      listByBooking: answer,
      delete: answer,
    },
    photos: {
      get: answer,
      put: answer,
      listByBooking: answer,
      markDeleted: answer,
      delete: answer,
    },
    galleries: {
      getByBooking: answer,
      getByLinkTokenHash: answer,
      list: answer,
      put: answer,
    },
    orders: {
      getByBooking: answer,
      list: answer,
      getBySession: answer,
      put: answer,
    },
    reviews: {
      get: answer,
      getByBooking: answer,
      getByTokenHash: answer,
      list: answer,
      put: answer,
    },
    payments: {
      get: answer,
      list: answer,
      put: answer,
      getBySession: answer,
      listByBooking: answer,
      listRestoringByBooking: answer,
      listByPaymentIntent: answer,
      putIfAbsent: answer,
    },
    referredBookings: { listByReferrer: answer },
    emailTemplates: collection,
  };
}

type Read = (r: AdminContentReader) => Promise<unknown>;
const reads: readonly [string, Read, DocumentType][] = [
  ["a policy's versions", (r) => r.policyVersions("release"), "policyVersion"],
  ["the policies", (r) => r.policies(), "policyVersion"],
  ["the page texts", (r) => r.pageTexts(), "pageText"],
  ["the services", (r) => r.services(), "service"],
  ["the pricing settings", (r) => r.pricingSettings(), "pricingSettings"],
];

const version = (
  policyId: PolicyId,
  label: string,
  status: PolicyVersionDocument["status"],
): PolicyVersionDocument => ({
  ...draft(policyId, label),
  id: `${policyId}-${label}`,
  type: "policyVersion",
  status,
  updatedAt: now,
  ...(status === "draft" ? {} : { publishedAt: now }),
});

describe("F-08 AC-040 admin read functions", () => {
  it("F-08 AC-040 lists every version of a policy, drafts included, newest first", async () => {
    const reader = createAdminContentReader(await filledRepositories());
    const result = await reader.policyVersions("release");
    expect(result.ok && result.value.map((v) => [v.version, v.status])).toEqual(
      [
        ["v0.3", "draft"],
        ["v0.2", "published"],
        ["v0.1", "retired"],
      ],
    );
  });

  it("F-08 AC-040 orders versions by number, not by text (v0.10 after v0.9)", async () => {
    const repositories = createMemoryRepositories();
    const { policyVersions } = repositories;
    for (const label of ["v0.9", "v0.10"]) {
      await policyVersions.createDraft(draft("privacy", label), now);
      await policyVersions.publish("privacy", label, "pending", now);
    }
    const result =
      await createAdminContentReader(repositories).policyVersions("privacy");
    expect(result.ok && result.value.map((v) => v.version)).toEqual([
      "v0.10",
      "v0.9",
    ]);
  });

  it("F-08 AC-040 lists the eight policies with their published and draft versions", async () => {
    const reader = createAdminContentReader(await filledRepositories());
    const result = await reader.policies();
    if (!result.ok) throw new Error("policies expected");
    expect(result.value.map((p) => p.policyId)).toEqual([...POLICY_IDS]);
    const summary = result.value.map((p) => [
      p.policyId,
      p.published?.version,
      p.published?.legalReview,
      p.draft?.version,
    ]);
    expect(summary).toEqual(
      POLICY_IDS.map((policyId) => {
        if (policyId === "release") {
          return [policyId, "v0.2", "reviewed", "v0.3"];
        }
        if (policyId === "terms") {
          return [policyId, undefined, undefined, "v0.1"];
        }
        return [policyId, "v0.1", "pending", undefined];
      }),
    );
  });

  it("F-08 AC-040 lists the page texts with their updatedAt, in order", async () => {
    const repositories = await filledRepositories();
    const faq = samples.pageTexts.find((p) => p.id === "faq");
    if (!faq) throw new Error("a sample FAQ page text");
    await repositories.pageTexts.put({ ...faq, updatedAt: now });
    const result = await createAdminContentReader(repositories).pageTexts();
    if (!result.ok) throw new Error("page texts expected");
    expect(result.value.map((p) => p.id)).toEqual([...PAGE_TEXT_IDS]);
    for (const page of result.value) {
      const sample = samples.pageTexts.find((p) => p.id === page.id);
      expect(page.updatedAt).toBe(page.id === "faq" ? now : sample?.updatedAt);
    }
  });

  it("F-08 AC-040 the public reader still never returns a draft", async () => {
    const repositories = await filledRepositories();
    const reader = createContentReader(repositories);
    expect(await reader.policyVersion("release", "v0.3")).toEqual({
      ok: false,
      error: { code: "not_found", documentType: "policyVersion" },
    });
    expect(await reader.currentPolicyVersion("terms")).toEqual({
      ok: false,
      error: { code: "not_found", documentType: "policyVersion" },
    });
    const current = await reader.currentPolicyVersion("release");
    expect(current.ok && current.value.version).toBe("v0.2");
  });

  it("F-08 AC-040 a policy with no version and a missing page text are not_found", async () => {
    const repositories = createMemoryRepositories();
    const [first] = samples.pageTexts;
    if (!first) throw new Error("a sample page text");
    await repositories.pageTexts.put(first);
    const reader = createAdminContentReader(repositories);
    expect(await reader.policyVersions("privacy")).toEqual({
      ok: false,
      error: { code: "not_found", documentType: "policyVersion" },
    });
    expect(await reader.pageTexts()).toEqual({
      ok: false,
      error: { code: "not_found", documentType: "pageText" },
    });
  });

  it("F-08 AC-040 an empty store lists the eight policies with no versions", async () => {
    const result = await createAdminContentReader(
      createMemoryRepositories(),
    ).policies();
    expect(result).toEqual({
      ok: true,
      value: POLICY_IDS.map((policyId) => ({ policyId })),
    });
  });

  it.each([
    [
      "two published versions",
      [
        version("gallery", "v0.1", "published"),
        version("gallery", "v0.2", "published"),
      ],
    ],
    [
      "two drafts",
      [
        version("gallery", "v0.1", "draft"),
        version("gallery", "v0.2", "draft"),
      ],
    ],
  ])(
    "F-08 AC-040 %s of a policy are an invalid_document",
    async (_name, stored) => {
      const repositories = createMemoryRepositories();
      const policyVersions = {
        ...repositories.policyVersions,
        list: async (policyId: PolicyId) => ({
          ok: true as const,
          value: policyId === "gallery" ? stored : [],
        }),
      };
      const reader = createAdminContentReader({
        ...repositories,
        policyVersions,
      });
      expect(await reader.policies()).toEqual({
        ok: false,
        error: { code: "invalid_document", documentType: "policyVersion" },
      });
    },
  );

  it.each(
    reads.flatMap(
      (read) =>
        [
          [...read, "unavailable"],
          [...read, "invalid_document"],
        ] as const,
    ),
  )(
    "F-08 AC-040 %s passes on the repository's %s",
    async (_name, read, documentType, code) => {
      const reader = createAdminContentReader(
        brokenRepositories(() =>
          Promise.resolve({
            ok: false,
            error: { code, documentType },
          } as never),
        ),
      );
      expect(await read(reader)).toEqual({
        ok: false,
        error: { code, documentType },
      });
    },
  );

  it.each(reads)(
    "F-08 AC-040 %s reports a throwing repository as unavailable",
    async (_name, read, documentType) => {
      const reader = createAdminContentReader(
        brokenRepositories(() => Promise.reject(new Error("SDK failure"))),
      );
      expect(await read(reader)).toEqual({
        ok: false,
        error: { code: "unavailable", documentType },
      });
    },
  );
});

describe("F-11 AC-004 AC-017 admin catalog reads", () => {
  it("F-11 AC-004 lists every service, active and inactive, in sort order", async () => {
    const repositories = createMemoryRepositories();
    const [first, ...rest] = samples.services;
    if (!first) throw new Error("a sample service");
    for (const service of [{ ...first, active: false }, ...rest]) {
      await repositories.services.put(service);
    }
    const result = await createAdminContentReader(repositories).services();
    expect(result.ok && result.value.map((s) => [s.id, s.active])).toEqual(
      samples.services.map((s, index) => [s.id, index !== 0]),
    );
  });

  it("F-11 AC-017 returns the pricing settings as stored", async () => {
    const repositories = createMemoryRepositories();
    await repositories.pricingSettings.put(samples.pricingSettings);
    expect(
      await createAdminContentReader(repositories).pricingSettings(),
    ).toEqual({ ok: true, value: samples.pricingSettings });
  });

  it("F-11 AC-011 missing pricing settings are not_found", async () => {
    expect(
      await createAdminContentReader(
        createMemoryRepositories(),
      ).pricingSettings(),
    ).toEqual({
      ok: false,
      error: { code: "not_found", documentType: "pricingSettings" },
    });
  });
});

describe("F-31 AC-006 AC-011 admin filter read", () => {
  it("F-31 AC-006 lists the filters in order with the photos that use each, drafts included", async () => {
    const repositories = createMemoryRepositories();
    await repositories.portfolioFilters.put(samples.portfolioFilters);
    const [photo] = samples.portfolioPhotos;
    if (!photo) throw new Error("a sample photo");
    await repositories.portfolioPhotos.put({
      ...photo,
      id: "a",
      filters: ["dogs"],
    });
    await repositories.portfolioPhotos.put({
      ...photo,
      id: "b",
      published: false,
      filters: ["dogs", "cats"],
    });
    const result =
      await createAdminContentReader(repositories).portfolioFilters();
    expect(
      result.ok && result.value.map((f) => [f.filter.key, f.photoCount]),
    ).toEqual([
      ["dogs", 2],
      ["cats", 1],
    ]);
  });

  it("F-31 AC-006 a filter no photo uses has a count of zero", async () => {
    const repositories = createMemoryRepositories();
    await repositories.portfolioFilters.put(samples.portfolioFilters);
    const result =
      await createAdminContentReader(repositories).portfolioFilters();
    expect(result.ok && result.value.map((f) => f.photoCount)).toEqual([0, 0]);
  });

  it("F-31 AC-011 a missing list is not_found and a throwing repository is unavailable", async () => {
    expect(
      await createAdminContentReader(
        createMemoryRepositories(),
      ).portfolioFilters(),
    ).toEqual({
      ok: false,
      error: { code: "not_found", documentType: "portfolioFilters" },
    });
    const broken = createAdminContentReader(
      brokenRepositories(() => Promise.reject(new Error("SDK failure"))),
    );
    expect(await broken.portfolioFilters()).toEqual({
      ok: false,
      error: { code: "unavailable", documentType: "portfolioFilters" },
    });
  });
});
