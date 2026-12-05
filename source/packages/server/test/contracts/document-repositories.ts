import { describe, expect, it } from "vitest";
import type {
  CollectionRepository,
  PageTextRepository,
  PortfolioPhotoRepository,
  PricingSettingsRepository,
  ServiceRepository,
  SingletonRepository,
  StudioSettingsRepository,
} from "../../src/index";
import * as samples from "./samples";

// The contract suites of the five simple repositories (F-07 AC-006). Each is a
// function taking a factory of empty repositories, so the same suite runs
// against the in-memory implementations here and against Cosmos DB in the
// emulator run.

export type Make<Repository> = () => Repository | Promise<Repository>;

function singletonContract<Doc extends { updatedAt: string }>(
  name: string,
  make: Make<SingletonRepository<Doc>>,
  sample: Doc,
): void {
  describe(`F-07 ${name} repository contract`, () => {
    it("F-07 AC-006 reads a missing document as not found, not an error", async () => {
      const repository = await make();
      expect(await repository.get()).toEqual({ ok: true, value: null });
    });

    it("F-07 AC-006 reads back a written document equal", async () => {
      const repository = await make();
      expect(await repository.put(sample)).toEqual({ ok: true, value: sample });
      expect(await repository.get()).toEqual({ ok: true, value: sample });
    });

    it("F-07 AC-006 replaces the document on a second write", async () => {
      const repository = await make();
      const changed = { ...sample, updatedAt: "2026-12-06T10:00:00.000Z" };
      await repository.put(sample);
      await repository.put(changed);
      expect(await repository.get()).toEqual({ ok: true, value: changed });
    });
  });
}

function collectionContract<
  Doc extends { id: Id; updatedAt: string },
  Id extends string,
>(
  name: string,
  make: Make<CollectionRepository<Doc, Id>>,
  ordered: readonly Doc[],
  missingId: Id,
  tied: readonly Doc[] = [],
): void {
  const putAll = async (
    repository: CollectionRepository<Doc, Id>,
    documents: readonly Doc[] = ordered,
  ) => {
    for (const document of [...documents].reverse()) {
      await repository.put(document);
    }
  };

  describe(`F-07 ${name} repository contract`, () => {
    it("F-07 AC-006 reads a missing document as not found, not an error", async () => {
      const repository = await make();
      await putAll(repository);
      expect(await repository.get(missingId)).toEqual({
        ok: true,
        value: null,
      });
    });

    it("F-07 AC-006 reads back each written document equal", async () => {
      const repository = await make();
      await putAll(repository);
      for (const document of ordered) {
        expect(await repository.get(document.id)).toEqual({
          ok: true,
          value: document,
        });
      }
    });

    it("F-07 AC-006 lists the documents in their defined order", async () => {
      const repository = await make();
      expect(await repository.list()).toEqual({ ok: true, value: [] });
      await putAll(repository);
      expect(await repository.list()).toEqual({ ok: true, value: ordered });
    });

    if (tied.length > 0) {
      it("F-07 AC-006 lists documents of the same order by id", async () => {
        const repository = await make();
        await putAll(repository, tied);
        expect(await repository.list()).toEqual({ ok: true, value: tied });
      });
    }

    it("F-07 AC-006 replaces the document with the same id", async () => {
      const repository = await make();
      await putAll(repository);
      const [first, ...rest] = ordered;
      if (first === undefined) throw new Error("no sample documents");
      const changed = { ...first, updatedAt: "2026-12-06T10:00:00.000Z" };
      await repository.put(changed);
      expect(await repository.list()).toEqual({
        ok: true,
        value: [changed, ...rest],
      });
    });
  });
}

export const studioSettingsContract = (make: Make<StudioSettingsRepository>) =>
  singletonContract("studio settings", make, samples.studioSettings);

export const pricingSettingsContract = (
  make: Make<PricingSettingsRepository>,
) => singletonContract("pricing settings", make, samples.pricingSettings);

export const pageTextContract = (make: Make<PageTextRepository>) => {
  const [missing, ...present] = samples.pageTexts;
  if (missing === undefined) throw new Error("no page text samples");
  collectionContract("page text", make, present, missing.id);
};

export const serviceContract = (make: Make<ServiceRepository>) =>
  collectionContract(
    "service",
    make,
    samples.services,
    "service-missing",
    samples.tiedServices,
  );

export const portfolioPhotoContract = (make: Make<PortfolioPhotoRepository>) =>
  collectionContract(
    "portfolio photo",
    make,
    samples.portfolioPhotos,
    "photo-missing",
    samples.tiedPortfolioPhotos,
  );
