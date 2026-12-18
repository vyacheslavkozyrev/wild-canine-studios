import { describe, expect, it } from "vitest";
import type {
  AppendOnlyRepository,
  BookingRepository,
  CollectionRepository,
  EmailTemplateRepository,
  HolidayDateRepository,
  PageTextRepository,
  PayoutRepository,
  PortfolioPhotoRepository,
  PortfolioFilterListRepository,
  PricingSettingsRepository,
  ReferralShareRepository,
  ReferrerRepository,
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

export const portfolioFilterListContract = (
  make: Make<PortfolioFilterListRepository>,
) => {
  singletonContract("portfolio filters", make, samples.portfolioFilters);
  describe("F-31 portfolio filter list repository", () => {
    it("F-31 AC-005 reads no list before the first save", async () => {
      const repository = await make();
      expect(await repository.get()).toEqual({ ok: true, value: null });
    });

    it("F-31 AC-005 saves a changed list in place of the whole earlier list", async () => {
      const repository = await make();
      const changed = {
        ...samples.portfolioFilters,
        filters: samples.portfolioFilters.filters.slice(0, 1),
      };
      await repository.put(samples.portfolioFilters);
      await repository.put(changed);
      expect(await repository.get()).toEqual({ ok: true, value: changed });
    });
  });
};

export const pageTextContract = (make: Make<PageTextRepository>) => {
  const [missing, ...present] = samples.pageTexts;
  if (missing === undefined) throw new Error("no page text samples");
  collectionContract("page text", make, present, missing.id);
};

export const serviceContract = (make: Make<ServiceRepository>) => {
  collectionContract(
    "service",
    make,
    samples.services,
    "service-missing",
    samples.tiedServices,
  );

  describe("F-11 service repository contract: replace together", () => {
    const store = async () => {
      const repository = await make();
      for (const service of samples.services) await repository.put(service);
      return repository;
    };
    const [first, second] = samples.services;
    if (first === undefined || second === undefined) {
      throw new Error("two sample services");
    }
    const later = "2026-12-06T10:00:00.000Z";

    it("F-11 AC-022 replaces every given service", async () => {
      const repository = await store();
      const swapped = [
        { ...first, sortOrder: second.sortOrder, updatedAt: later },
        { ...second, sortOrder: first.sortOrder, updatedAt: later },
      ];
      expect(await repository.replaceAll(swapped)).toEqual({
        ok: true,
        value: swapped,
      });
      for (const service of swapped) {
        expect(await repository.get(service.id)).toEqual({
          ok: true,
          value: service,
        });
      }
    });

    it("F-11 AC-016 writes none when one of them is not stored", async () => {
      const repository = await store();
      const result = await repository.replaceAll([
        { ...first, updatedAt: later },
        { ...second, id: "service-missing" },
      ]);
      expect(result).toEqual({
        ok: false,
        error: { code: "unavailable", documentType: "service" },
      });
      expect(await repository.list()).toEqual({
        ok: true,
        value: samples.services,
      });
    });
  });
};

export const portfolioPhotoContract = (
  make: Make<PortfolioPhotoRepository>,
) => {
  collectionContract(
    "portfolio photo",
    make,
    samples.portfolioPhotos,
    "photo-missing",
    samples.tiedPortfolioPhotos,
  );

  describe("F-10 portfolio photo repository contract: delete", () => {
    it("F-10 AC-029 deletes one photo and keeps the others", async () => {
      const repository = await make();
      for (const photo of samples.portfolioPhotos) await repository.put(photo);
      const [first, ...rest] = samples.portfolioPhotos;
      if (first === undefined) throw new Error("no sample documents");
      expect(await repository.delete(first.id)).toEqual({
        ok: true,
        value: null,
      });
      expect(await repository.get(first.id)).toEqual({ ok: true, value: null });
      expect(await repository.list()).toEqual({ ok: true, value: rest });
    });

    it("F-10 AC-029 deleting a photo that is not stored is not an error", async () => {
      const repository = await make();
      expect(await repository.delete("photo-missing")).toEqual({
        ok: true,
        value: null,
      });
    });
  });
};

export const holidayDateContract = (make: Make<HolidayDateRepository>) => {
  collectionContract(
    "holiday date",
    make,
    samples.holidayDates,
    "holiday-missing",
    samples.tiedHolidayDates,
  );

  describe("F-12 holiday date repository contract: delete", () => {
    it("F-12 AC-002 deletes one date and keeps the others", async () => {
      const repository = await make();
      for (const date of samples.holidayDates) await repository.put(date);
      const [first, ...rest] = samples.holidayDates;
      if (first === undefined) throw new Error("no sample documents");
      expect(await repository.delete(first.id)).toEqual({
        ok: true,
        value: null,
      });
      expect(await repository.get(first.id)).toEqual({ ok: true, value: null });
      expect(await repository.list()).toEqual({ ok: true, value: rest });
    });

    it("F-12 AC-002 deleting a date that is not stored is not an error", async () => {
      const repository = await make();
      expect(await repository.delete("holiday-missing")).toEqual({
        ok: true,
        value: null,
      });
    });
  });
};

export const holidayDateVersionContract = (
  make: Make<HolidayDateRepository>,
) => {
  const [first] = samples.holidayDates;
  if (first === undefined) throw new Error("no sample documents");

  describe("F-14 holiday date repository contract: conditional write", () => {
    it("F-14 AC-031 writes when the stored version is the expected one, and raises it by one", async () => {
      const repository = await make();
      await repository.put(first);
      const held = { ...first, published: false };
      expect(await repository.putIfVersion(held, first.version)).toEqual({
        ok: true,
        value: { ...held, version: first.version + 1 },
      });
      expect(await repository.get(first.id)).toEqual({
        ok: true,
        value: { ...held, version: first.version + 1 },
      });
    });

    it("F-14 AC-031 refuses as a conflict, and writes nothing, when the stored version moved", async () => {
      const repository = await make();
      await repository.put(first);
      await repository.putIfVersion(first, first.version);
      const refused = await repository.putIfVersion(
        { ...first, published: false },
        first.version,
      );
      expect(refused).toEqual({
        ok: false,
        error: { code: "conflict", documentType: "holidayDate" },
      });
      expect(await repository.get(first.id)).toEqual({
        ok: true,
        value: { ...first, version: first.version + 1 },
      });
    });

    it("F-14 AC-031 refuses as a conflict a date that is not stored", async () => {
      const repository = await make();
      expect(await repository.putIfVersion(first, 0)).toEqual({
        ok: false,
        error: { code: "conflict", documentType: "holidayDate" },
      });
    });
  });
};

export const bookingContract = (make: Make<BookingRepository>) => {
  const putAll = async (repository: BookingRepository) => {
    for (const booking of [...samples.bookings].reverse()) {
      await repository.put(booking);
    }
  };

  describe("F-14 booking repository contract", () => {
    it("F-14 AC-022 reads a missing booking as not found, and a written one back equal", async () => {
      const repository = await make();
      await putAll(repository);
      expect(await repository.get("booking-missing")).toEqual({
        ok: true,
        value: null,
      });
      for (const booking of samples.bookings) {
        expect(await repository.get(booking.id)).toEqual({
          ok: true,
          value: booking,
        });
      }
    });

    it("F-14 AC-022 replaces the booking with the same id", async () => {
      const repository = await make();
      await putAll(repository);
      const [first] = samples.bookings;
      if (first === undefined) throw new Error("no sample documents");
      const changed = { ...first, status: "declined" as const };
      await repository.put(changed);
      expect(await repository.get(first.id)).toEqual({
        ok: true,
        value: changed,
      });
    });

    it("F-16 AC-010 stores a booking only while its status is the expected one", async () => {
      const repository = await make();
      await putAll(repository);
      const [first] = samples.bookings;
      if (first === undefined) throw new Error("no sample documents");
      const moved = { ...first, status: "declined" as const };
      const refused = await repository.putIfStatus(
        moved,
        first.status === "declined" ? "confirmed" : "declined",
      );
      expect(refused).toEqual({
        ok: false,
        error: { code: "conflict", documentType: "booking" },
      });
      expect(await repository.get(first.id)).toEqual({
        ok: true,
        value: first,
      });
      expect(await repository.putIfStatus(moved, first.status)).toEqual({
        ok: true,
        value: moved,
      });
      expect(await repository.get(first.id)).toEqual({
        ok: true,
        value: moved,
      });
      expect(
        await repository.putIfStatus(
          { ...first, id: "booking-gone" },
          "requested",
        ),
      ).toEqual({
        ok: false,
        error: { code: "conflict", documentType: "booking" },
      });
    });

    it("F-16 AC-012 finds a booking by the hash of its pay token", async () => {
      const repository = await make();
      await putAll(repository);
      const [first] = samples.bookings;
      if (first === undefined) throw new Error("no sample documents");
      const tokened = { ...first, payTokenHash: "hash-pay-token-1" };
      await repository.put(tokened);
      expect(await repository.getByPayTokenHash("hash-pay-token-1")).toEqual({
        ok: true,
        value: tokened,
      });
      expect(await repository.getByPayTokenHash("hash-unknown")).toEqual({
        ok: true,
        value: null,
      });
    });

    it("F-14 AC-022 lists the recent bookings of a fingerprint, newest first", async () => {
      const repository = await make();
      await putAll(repository);
      expect(
        await repository.listRecentByFingerprint(
          "fp-a",
          "2026-12-10T11:00:00.000Z",
        ),
      ).toEqual({ ok: true, value: samples.bookings.slice(0, 2) });
      expect(
        await repository.listRecentByFingerprint(
          "fp-a",
          "2026-12-10T11:00:00.001Z",
        ),
      ).toEqual({ ok: true, value: samples.bookings.slice(0, 1) });
      expect(
        await repository.listRecentByFingerprint(
          "fp-none",
          "2026-12-10T00:00:00.000Z",
        ),
      ).toEqual({ ok: true, value: [] });
    });

    it("F-15 AC-039 deletes a booking, and a missing one is not an error", async () => {
      const repository = await make();
      await putAll(repository);
      const [first, second] = samples.bookings;
      if (first === undefined || second === undefined) {
        throw new Error("no sample documents");
      }
      expect(await repository.delete(first.id)).toEqual({
        ok: true,
        value: null,
      });
      expect(await repository.delete(first.id)).toEqual({
        ok: true,
        value: null,
      });
      expect(await repository.get(first.id)).toEqual({ ok: true, value: null });
      expect(await repository.get(second.id)).toEqual({
        ok: true,
        value: second,
      });
    });

    it("F-15 AC-039 lists every booking, newest first", async () => {
      const repository = await make();
      expect(await repository.list()).toEqual({ ok: true, value: [] });
      await putAll(repository);
      expect(await repository.list()).toEqual({
        ok: true,
        value: samples.bookings,
      });
    });

    it("F-14 AC-022 lists the bookings of a referrer, newest first, and none for another", async () => {
      const repository = await make();
      await putAll(repository);
      expect(await repository.listByReferrer("referrer-1")).toEqual({
        ok: true,
        value: [samples.bookings[0], samples.bookings[3]],
      });
      expect(await repository.listByReferrer("referrer-9")).toEqual({
        ok: true,
        value: [],
      });
    });
  });
};

export const emailTemplateContract = (make: Make<EmailTemplateRepository>) =>
  collectionContract(
    "email template",
    make,
    samples.emailTemplates,
    "booking-approved",
  );

export const referrerContract = (make: Make<ReferrerRepository>) =>
  collectionContract(
    "referrer",
    make,
    samples.referrers,
    "referrer-missing",
    samples.tiedReferrers,
  );

function appendOnlyContract<Doc extends { id: string; referrerId: string }>(
  name: string,
  make: Make<AppendOnlyRepository<Doc>>,
  newestFirst: readonly Doc[],
  other: Doc,
): void {
  describe(`F-13 ${name} repository contract`, () => {
    const store = async () => {
      const repository = await make();
      for (const document of [...newestFirst].reverse()) {
        await repository.append(document);
      }
      await repository.append(other);
      return repository;
    };
    const [first] = newestFirst;
    if (first === undefined) throw new Error("no sample documents");

    it("F-13 AC-002 lists one referrer's documents newest first, without another's", async () => {
      const repository = await store();
      expect(await repository.listByReferrer(first.referrerId)).toEqual({
        ok: true,
        value: newestFirst,
      });
      expect(await repository.listByReferrer(other.referrerId)).toEqual({
        ok: true,
        value: [other],
      });
    });

    it("F-23 AC-033 lists every document of every referrer in one read, newest first, and none when empty", async () => {
      expect(await (await make()).list()).toEqual({ ok: true, value: [] });
      const repository = await store();
      const listed = await repository.list();
      if (!listed.ok) throw new Error("list failed");
      expect(listed.value).toHaveLength(newestFirst.length + 1);
      expect(new Set(listed.value.map((d) => d.id))).toEqual(
        new Set([...newestFirst, other].map((d) => d.id)),
      );
      const own = listed.value.filter((d) => d.referrerId === first.referrerId);
      expect(own).toEqual(newestFirst);
    });

    it("F-13 AC-002 lists nothing for a referrer with none", async () => {
      const repository = await store();
      expect(await repository.listByReferrer("referrer-none")).toEqual({
        ok: true,
        value: [],
      });
    });

    it("F-13 AC-002 refuses a document whose id is stored and keeps the stored one", async () => {
      const repository = await store();
      const result = await repository.append({
        ...first,
        updatedAt: "2026-12-09T10:00:00.000Z",
      });
      expect(result.ok).toBe(false);
      expect(await repository.listByReferrer(first.referrerId)).toEqual({
        ok: true,
        value: newestFirst,
      });
    });

    it("F-13 AC-002 has no update and no delete", async () => {
      const repository = await make();
      expect(Object.keys(repository).sort()).toEqual([
        "append",
        "list",
        "listByReferrer",
      ]);
    });
  });
}

export const referralShareContract = (make: Make<ReferralShareRepository>) =>
  appendOnlyContract(
    "referral share",
    make,
    samples.referralShares,
    samples.otherReferralShare,
  );

export const payoutContract = (make: Make<PayoutRepository>) =>
  appendOnlyContract("payout", make, samples.payouts, samples.otherPayout);
