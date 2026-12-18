import { describe, expect, it } from "vitest";
import type { PolicyDraftInput, PolicyVersionDocument } from "@wcs/core";
import {
  createContentReader,
  createMemoryRepositories,
  pageTag,
  policyTag,
  type ContentReader,
  type DocumentType,
  type Repositories,
} from "../src/index";
import * as samples from "./contracts/samples";

const now = "2026-12-05T12:00:00.000Z";

const draft = (version: string): PolicyDraftInput => ({
  policyId: "release",
  version,
  legalReview: "pending",
  title: { en: "Release", es: "Autorización" },
  body: { en: `Text ${version}`, es: `Texto ${version}` },
});

/** A store with every type; release v0.1 retired, v0.2 published, v0.3 a draft. */
async function filledReader(): Promise<ContentReader> {
  const repositories = createMemoryRepositories();
  await repositories.studioSettings.put(samples.studioSettings);
  await repositories.pricingSettings.put(samples.pricingSettings);
  for (const page of samples.pageTexts) await repositories.pageTexts.put(page);
  const [first, second, third] = samples.services;
  if (!first || !second || !third) throw new Error("three sample services");
  for (const service of [{ ...second, active: false }, third, first]) {
    await repositories.services.put(service);
  }
  for (const [index, photo] of samples.portfolioPhotos.entries()) {
    await repositories.portfolioPhotos.put({
      ...photo,
      bestPhoto: true,
      published: index !== 1,
    });
  }
  const [photo] = samples.portfolioPhotos;
  if (!photo) throw new Error("a sample photo");
  await repositories.portfolioPhotos.put({
    ...photo,
    id: "photo-not-best",
    bestPhoto: false,
  });
  const { policyVersions } = repositories;
  await policyVersions.createDraft(draft("v0.1"), now);
  await policyVersions.publish("release", "v0.1", "pending", now);
  await policyVersions.createDraft(draft("v0.2"), now);
  await policyVersions.publish("release", "v0.2", "pending", now);
  await policyVersions.createDraft(draft("v0.3"), now);
  return createContentReader(repositories);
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

type Read = (r: ContentReader) => Promise<unknown>;
const reads: readonly [string, Read, DocumentType][] = [
  ["studio settings", (r) => r.studioSettings(), "studioSettings"],
  ["a page text", (r) => r.pageText("faq"), "pageText"],
  ["current policy", (r) => r.currentPolicyVersion("release"), "policyVersion"],
  ["a version", (r) => r.policyVersion("release", "v0.1"), "policyVersion"],
  ["the active services", (r) => r.activeServices(), "service"],
  ["the pricing settings", (r) => r.pricingSettings(), "pricingSettings"],
  ["the featured photos", (r) => r.featuredPhotos(), "portfolioPhoto"],
  ["the portfolio filters", (r) => r.portfolioFilters(), "portfolioFilters"],
  ["signature", (r) => r.policyVersionForSignature("release"), "policyVersion"],
];

describe("F-07 AC-011 read functions", () => {
  it("F-07 AC-011 reads the studio settings, a page text and the pricing settings", async () => {
    const reader = await filledReader();
    expect(await reader.studioSettings()).toEqual({
      ok: true,
      value: samples.studioSettings,
    });
    expect(await reader.pageText("about")).toEqual({
      ok: true,
      value: samples.pageTexts.find((page) => page.id === "about"),
    });
    expect(await reader.pricingSettings()).toEqual({
      ok: true,
      value: samples.pricingSettings,
    });
  });

  it("F-07 AC-011 lists the active services in sort order and the published best photos in order", async () => {
    const reader = await filledReader();
    const services = await reader.activeServices();
    expect(services.ok && services.value.map((s) => s.id)).toEqual([
      samples.services[0]?.id,
      samples.services[2]?.id,
    ]);
    const photos = await reader.featuredPhotos();
    expect(photos.ok && photos.value.map((p) => p.id)).toEqual([
      samples.portfolioPhotos[0]?.id,
      samples.portfolioPhotos[2]?.id,
    ]);
  });

  it("F-07 AC-011 AC-017 reads the current published version (also for a signature) and a retired one, never a draft", async () => {
    const reader = await filledReader();
    expect(await reader.policyVersionForSignature("release")).toEqual({
      ok: true,
      value: "v0.2",
    });
    const current = await reader.currentPolicyVersion("release");
    expect(current.ok && current.value.version).toBe("v0.2");
    const retired = await reader.policyVersion("release", "v0.1");
    expect(retired.ok && retired.value.status).toBe("retired");
    for (const version of ["v0.3", "v9.0"]) {
      expect(await reader.policyVersion("release", version)).toEqual({
        ok: false,
        error: { code: "not_found", documentType: "policyVersion" },
      });
    }
  });

  it.each(reads)(
    "F-07 AC-011 %s is not_found in an empty store",
    async (_name, read, documentType) => {
      const result = await read(
        createContentReader(createMemoryRepositories()),
      );
      if (documentType === "service" || documentType === "portfolioPhoto") {
        expect(result).toEqual({ ok: true, value: [] });
      } else {
        expect(result).toEqual({
          ok: false,
          error: { code: "not_found", documentType },
        });
      }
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
    "F-07 AC-011 %s passes on the repository's %s",
    async (_name, read, documentType, code) => {
      const reader = createContentReader(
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
    "F-07 AC-011 %s reports a throwing repository as unavailable",
    async (_name, read, documentType) => {
      const reader = createContentReader(
        brokenRepositories(() => Promise.reject(new Error("SDK failure"))),
      );
      expect(await read(reader)).toEqual({
        ok: false,
        error: { code: "unavailable", documentType },
      });
    },
  );

  it("F-07 AC-011 two published versions of a policy are an invalid_document", async () => {
    const published = (version: string): PolicyVersionDocument => ({
      ...draft(version),
      id: `release-${version}`,
      type: "policyVersion",
      status: "published",
      updatedAt: now,
      publishedAt: now,
    });
    const repositories = createMemoryRepositories();
    const reader = createContentReader({
      ...repositories,
      policyVersions: {
        ...repositories.policyVersions,
        list: () =>
          Promise.resolve({
            ok: true,
            value: [published("v0.1"), published("v0.2")],
          }),
      },
    });
    expect(await reader.currentPolicyVersion("release")).toEqual({
      ok: false,
      error: { code: "invalid_document", documentType: "policyVersion" },
    });
  });
});

describe("F-31 AC-005 portfolio filter read", () => {
  it("F-31 AC-005 reads the filters in order", async () => {
    const repositories = createMemoryRepositories();
    await repositories.portfolioFilters.put(samples.portfolioFilters);
    const result = await createContentReader(repositories).portfolioFilters();
    expect(result).toEqual({
      ok: true,
      value: samples.portfolioFilters.filters,
    });
  });

  it("F-31 AC-005 a list that is not stored is not_found", async () => {
    expect(
      await createContentReader(createMemoryRepositories()).portfolioFilters(),
    ).toEqual({
      ok: false,
      error: { code: "not_found", documentType: "portfolioFilters" },
    });
  });
});

describe("F-07 AC-013 cache tags", () => {
  it("F-07 AC-013 names a page text's and a policy's tag", () => {
    expect(pageTag("faq")).toBe("page:faq");
    expect(policyTag("release")).toBe("policy:release");
  });
});
