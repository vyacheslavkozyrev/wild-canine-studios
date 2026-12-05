import {
  DEFAULT_PRICING_SETTINGS,
  LAUNCH_SERVICES,
  PAGE_TEXT_IDS,
  POLICY_IDS,
  SERVICE_AREA,
  STUDIO,
  validatePageTextDocument,
  validatePolicyVersion,
  validatePortfolioPhotoDocument,
  validatePricingSettingsDocument,
  validateServiceDocument,
  validateStudioSettingsDocument,
  type Result,
} from "@wcs/core";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FEATURED_PHOTOS } from "../src/seed/featured-photos";
import {
  launchDocuments,
  SEED_CONTENT_DIR,
  splitSeedFile,
} from "../src/seed/launch";

const now = "2026-12-05T10:00:00.000Z";
const documents = launchDocuments(now);
const locales = ["en", "es"] as const;

/** The file `<locale>/<name>.md` of the seed data, as it is on disk. */
function seedFile(locale: string, name: string): string {
  return readFileSync(join(SEED_CONTENT_DIR, locale, `${name}.md`), "utf8");
}

/** Each launch document with its `core` validator. */
const checks: readonly (readonly [string, Result<unknown>])[] = [
  ["studioSettings", validateStudioSettingsDocument(documents.studioSettings)],
  ...documents.pageTexts.map(
    (d) => [d.id, validatePageTextDocument(d)] as const,
  ),
  ...documents.policyVersions.map(
    (d) => [d.id, validatePolicyVersion(d)] as const,
  ),
  [
    "pricingSettings",
    validatePricingSettingsDocument(documents.pricingSettings),
  ],
  ...documents.services.map((d) => [d.id, validateServiceDocument(d)] as const),
  ...documents.portfolioPhotos.map(
    (d) => [d.id, validatePortfolioPhotoDocument(d)] as const,
  ),
];

describe("F-07 AC-023 every launch document passes core's validation", () => {
  it.each(checks)("F-07 AC-023 %s is valid", (_, result) => {
    expect(result.ok ? undefined : result.error).toBeUndefined();
  });
});

describe("F-07 AC-023 the launch documents hold the launch content", () => {
  it("F-07 AC-023 the studio settings are STUDIO and SERVICE_AREA without the travel fee", () => {
    const { baseCity, baseState, radiusMiles, statement } = SERVICE_AREA;
    expect(documents.studioSettings).toEqual({
      ...STUDIO,
      id: "studioSettings",
      type: "studioSettings",
      serviceArea: { baseCity, baseState, radiusMiles, statement },
      updatedAt: now,
    });
    expect(documents.studioSettings.serviceArea).not.toHaveProperty(
      "travelFeeCents",
    );
  });

  it("F-07 AC-023 one page text per page, en and es bodies equal the moved files", () => {
    expect(documents.pageTexts.map((text) => text.id)).toEqual([
      ...PAGE_TEXT_IDS,
    ]);
    for (const text of documents.pageTexts) {
      for (const locale of locales) {
        expect(text.body[locale]).toBe(seedFile(locale, text.id));
      }
      expect(text.updatedAt).toBe(now);
    }
  });

  it("F-07 AC-023 the eight policies as v0.1, published, pending legal review, dated by their files", () => {
    expect(documents.policyVersions.map((policy) => policy.policyId)).toEqual([
      ...POLICY_IDS,
    ]);
    for (const policy of documents.policyVersions) {
      expect(policy).toMatchObject({
        id: `${policy.policyId}-v0.1`,
        version: "v0.1",
        status: "published",
        legalReview: "pending",
        updatedAt: "2026-12-02T00:00:00.000Z",
        publishedAt: "2026-12-02T00:00:00.000Z",
      });
      for (const locale of locales) {
        const file = splitSeedFile(
          seedFile(locale, `policies/${policy.policyId}`),
        );
        expect(policy.body[locale]).toBe(file.body);
        expect(policy.title[locale]).toBe(file.frontMatter.title);
      }
    }
  });

  it("F-07 AC-023 the launch services, pricing settings and best photos", () => {
    expect(documents.services).toEqual(
      LAUNCH_SERVICES.map((service) => ({
        ...service,
        type: "service",
        updatedAt: now,
      })),
    );
    expect(documents.pricingSettings).toEqual({
      ...DEFAULT_PRICING_SETTINGS,
      id: "pricingSettings",
      type: "pricingSettings",
      updatedAt: now,
    });
    expect(documents.portfolioPhotos).toHaveLength(6);
    expect(documents.portfolioPhotos.map((photo) => photo.id)).toEqual(
      FEATURED_PHOTOS.map((photo) => photo.id),
    );
    expect(documents.portfolioPhotos.map((photo) => photo.order)).toEqual([
      1, 2, 3, 4, 5, 6,
    ]);
    expect(
      documents.portfolioPhotos.every(
        (photo) => photo.published && photo.bestPhoto,
      ),
    ).toBe(true);
  });
});

describe("F-07 AC-025 the launch texts are seed data of server", () => {
  it("F-07 AC-023 a seed front matter line with no key is refused", () => {
    expect(() => splitSeedFile("---\ntitle Terms\n---\n")).toThrow("no key");
  });

  it("F-07 AC-025 every seed file is a page text or a policy, in both languages", () => {
    const names = (locale: string) =>
      readdirSync(join(SEED_CONTENT_DIR, locale), {
        recursive: true,
        encoding: "utf8",
      })
        .filter((name) => name.endsWith(".md"))
        .map((name) => name.replace(/\.md$/, "").replaceAll("\\", "/"))
        .sort();
    const expected = [
      ...PAGE_TEXT_IDS,
      ...POLICY_IDS.map((id) => `policies/${id}`),
    ].sort();
    expect(names("en")).toEqual(expected);
    expect(names("es")).toEqual(expected);
  });
});
