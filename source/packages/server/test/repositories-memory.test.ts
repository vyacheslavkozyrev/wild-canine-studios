import { describe, expect, it } from "vitest";
import {
  validateEmailTemplateDocument,
  validateHolidayDateDocument,
  validatePageTextDocument,
  validatePayoutDocument,
  validatePortfolioPhotoDocument,
  validatePortfolioFilterListDocument,
  validatePricingSettingsDocument,
  validateReferralShareDocument,
  validateReferrerDocument,
  validateServiceDocument,
  validateStudioSettingsDocument,
} from "@wcs/core";
import {
  createMemoryBookingRepository,
  createMemoryEmailTemplateRepository,
  createMemoryHolidayDateRepository,
  createMemoryPageTextRepository,
  createMemoryPayoutRepository,
  createMemoryPolicyVersionRepository,
  createMemoryPortfolioPhotoRepository,
  createMemoryPortfolioFilterListRepository,
  createMemoryPricingSettingsRepository,
  createMemoryReferralShareRepository,
  createMemoryReferrerRepository,
  createMemoryRepositories,
  createMemoryServiceRepository,
  createMemoryStudioSettingsRepository,
} from "../src/index";
import {
  bookingContract,
  emailTemplateContract,
  holidayDateContract,
  holidayDateVersionContract,
  pageTextContract,
  payoutContract,
  portfolioFilterListContract,
  portfolioPhotoContract,
  pricingSettingsContract,
  referralShareContract,
  referrerContract,
  serviceContract,
  studioSettingsContract,
} from "./contracts/document-repositories";
import { policyVersionContract } from "./contracts/policy-versions";
import * as samples from "./contracts/samples";

describe("F-07 AC-005 in-memory repositories", () => {
  studioSettingsContract(createMemoryStudioSettingsRepository);
  pageTextContract(createMemoryPageTextRepository);
  serviceContract(createMemoryServiceRepository);
  pricingSettingsContract(createMemoryPricingSettingsRepository);
  portfolioPhotoContract(createMemoryPortfolioPhotoRepository);
  portfolioFilterListContract(createMemoryPortfolioFilterListRepository);
  policyVersionContract(createMemoryPolicyVersionRepository);
  holidayDateContract(createMemoryHolidayDateRepository);
  holidayDateVersionContract(createMemoryHolidayDateRepository);
  bookingContract(createMemoryBookingRepository);
  emailTemplateContract(createMemoryEmailTemplateRepository);
  referrerContract(createMemoryReferrerRepository);
  referralShareContract(createMemoryReferralShareRepository);
  payoutContract(createMemoryPayoutRepository);

  it("F-14 AC-022 the referred booking reader lists the bookings that carry the referrer's code", async () => {
    const repositories = createMemoryRepositories();
    expect(await repositories.referredBookings.listByReferrer("r")).toEqual({
      ok: true,
      value: [],
    });
    for (const booking of samples.bookings) {
      await repositories.bookings.put(booking);
    }
    expect(
      await repositories.referredBookings.listByReferrer("referrer-1"),
    ).toEqual({
      ok: true,
      value: [
        {
          id: "booking-3",
          status: "requested",
          requestedAt: "2026-12-10T12:00:00.000Z",
          serviceName: "Standard session",
        },
        {
          id: "booking-1",
          status: "requested",
          requestedAt: "2026-12-10T10:00:00.000Z",
          serviceName: "Standard session",
        },
      ],
    });
  });

  it("F-07 AC-005 gives a set of empty repositories, one per document type", async () => {
    const repositories = createMemoryRepositories();
    expect(await repositories.studioSettings.get()).toEqual({
      ok: true,
      value: null,
    });
    expect(await repositories.services.list()).toEqual({ ok: true, value: [] });
    expect(await repositories.policyVersions.list("terms")).toEqual({
      ok: true,
      value: [],
    });
    expect(createMemoryRepositories().services).not.toBe(repositories.services);
  });

  it("F-07 AC-005 keeps its own copy of a document written or read", async () => {
    const repository = createMemoryServiceRepository();
    const [sample] = samples.services;
    if (sample === undefined) throw new Error("no service samples");
    const name = { ...sample.name };
    await repository.put({ ...sample, name });
    name.en = "Changed";
    const read = await repository.get(sample.id);
    if (!read.ok || read.value === null) throw new Error("sample not stored");
    Object.assign(read.value.name, { en: "Changed again" });
    expect(await repository.get(sample.id)).toEqual({
      ok: true,
      value: sample,
    });
  });

  it("F-07 AC-005 keeps its own copy of a policy version written or read", async () => {
    const repository = createMemoryPolicyVersionRepository();
    const input = {
      policyId: "terms" as const,
      version: "v0.1",
      legalReview: "pending" as const,
      title: { en: "Terms", es: "Términos" },
      body: { en: "Text.", es: "Texto." },
    };
    const written = await repository.createDraft(
      input,
      "2026-12-05T10:00:00.000Z",
    );
    if (!written.ok) throw new Error("draft refused");
    Object.assign(written.value.title, { en: "Changed" });
    const read = await repository.get("terms", "v0.1");
    if (!read.ok || read.value === null) throw new Error("draft not stored");
    Object.assign(read.value.title, { en: "Changed again" });
    expect(await repository.get("terms", "v0.1")).toMatchObject({
      ok: true,
      value: { title: input.title },
    });
  });
});

describe("F-07 AC-006 contract samples", () => {
  const cases: readonly [
    string,
    readonly unknown[],
    (input: unknown) => { ok: boolean },
  ][] = [
    [
      "studio settings",
      [samples.studioSettings],
      validateStudioSettingsDocument,
    ],
    [
      "pricing settings",
      [samples.pricingSettings],
      validatePricingSettingsDocument,
    ],
    [
      "portfolio filters",
      [samples.portfolioFilters],
      validatePortfolioFilterListDocument,
    ],
    ["email template", samples.emailTemplates, validateEmailTemplateDocument],
    ["page text", samples.pageTexts, validatePageTextDocument],
    [
      "service",
      [...samples.services, ...samples.tiedServices],
      validateServiceDocument,
    ],
    [
      "portfolio photo",
      [...samples.portfolioPhotos, ...samples.tiedPortfolioPhotos],
      validatePortfolioPhotoDocument,
    ],
    [
      "holiday date",
      [...samples.holidayDates, ...samples.tiedHolidayDates],
      validateHolidayDateDocument,
    ],
    [
      "referrer",
      [...samples.referrers, ...samples.tiedReferrers],
      validateReferrerDocument,
    ],
    [
      "referral share",
      [...samples.referralShares, samples.otherReferralShare],
      validateReferralShareDocument,
    ],
    [
      "payout",
      [...samples.payouts, samples.otherPayout],
      validatePayoutDocument,
    ],
  ];

  it.each(cases)(
    "F-07 AC-006 %s samples are valid by their core schema, so the emulator run can use them",
    (_name, documents, validate) => {
      for (const document of documents) {
        expect(validate(document).ok).toBe(true);
      }
    },
  );
});
