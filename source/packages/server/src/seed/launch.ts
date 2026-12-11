import {
  DEFAULT_PRICING_SETTINGS,
  LAUNCH_SERVICES,
  PAGE_TEXT_IDS,
  POLICY_IDS,
  PORTFOLIO_FILTERS_ID,
  PRICING_SETTINGS_ID,
  SERVICE_AREA,
  STUDIO,
  STUDIO_SETTINGS_ID,
  policyVersionId,
  validatePolicyFrontMatter,
  type DocumentTime,
  type PageTextDocument,
  type PolicyFrontMatter,
  type PolicyId,
  type PolicyVersionDocument,
  type PortfolioFilterListDocument,
  type PortfolioPhotoDocument,
  type PricingSettingsDocument,
  type ServiceDocument,
  type StudioSettingsDocument,
} from "@wcs/core";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { FEATURED_PHOTOS } from "./featured-photos.js";

// The launch content of F-06 as the documents of F-07 (AC-023): the seed
// script writes them once, and the tests use them as fixtures. The texts are
// the Markdown files under `seed/content/<locale>/`; the studio settings,
// services, prices and photos are the launch values.

/** The folder of the launch texts: `seed/content/{en,es}/` of this package. */
export const SEED_CONTENT_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "seed",
  "content",
);

export interface LaunchDocuments {
  readonly studioSettings: StudioSettingsDocument;
  readonly pageTexts: readonly PageTextDocument[];
  readonly policyVersions: readonly PolicyVersionDocument[];
  readonly pricingSettings: PricingSettingsDocument;
  readonly services: readonly ServiceDocument[];
  readonly portfolioFilters: PortfolioFilterListDocument;
  readonly portfolioPhotos: readonly PortfolioPhotoDocument[];
}

const FRONT_MATTER = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;

/** Splits the flat `key: value` front matter of a seed file from its body;
 * the fields are checked by `core` (`validatePolicyFrontMatter`). */
export function splitSeedFile(source: string) {
  const match = FRONT_MATTER.exec(source);
  const lines = (match?.[1] ?? "").split(/\r?\n/).filter((line) => line);
  const frontMatter = Object.fromEntries(
    lines.map((line) => {
      const colon = line.indexOf(":");
      if (colon < 1) throw new Error(`front matter line "${line}" has no key`);
      return [line.slice(0, colon), line.slice(colon + 1).trim()];
    }),
  );
  return { frontMatter, body: source.slice(match?.[0].length ?? 0) };
}

function readText(locale: "en" | "es", name: string) {
  const file = `${locale}/${name}.md`;
  const source = readFileSync(join(SEED_CONTENT_DIR, file), "utf8");
  return { file, ...splitSeedFile(source) };
}

function policyText(locale: "en" | "es", id: PolicyId) {
  const { file, frontMatter, body } = readText(locale, `policies/${id}`);
  const result = validatePolicyFrontMatter(frontMatter);
  if (!result.ok) {
    const field = result.error.path?.join(".") ?? "";
    throw new Error(
      `${file}: front matter field "${field}" is ${result.error.code}`,
    );
  }
  return { file, body, ...result.value };
}

/** The day a policy file was last updated, as a document time. */
function dayTime(updated: PolicyFrontMatter["updated"]): DocumentTime {
  return `${updated}T00:00:00.000Z`;
}

/**
 * A policy as its first published version: the version and date of its files,
 * which must agree in both languages; a file not yet attorney-reviewed
 * (`status: draft`, F-06 D6) is published with `legalReview: pending`.
 */
function launchPolicy(id: PolicyId): PolicyVersionDocument {
  const en = policyText("en", id);
  const es = policyText("es", id);
  for (const field of ["version", "status", "updated"] as const) {
    if (en[field] !== es[field]) {
      throw new Error(
        `${en.file} has ${field} ${en[field]} but ${es.file} has ${es[field]}`,
      );
    }
  }
  return {
    id: policyVersionId(id, en.version),
    type: "policyVersion",
    policyId: id,
    version: en.version,
    status: "published",
    legalReview: en.status === "reviewed" ? "reviewed" : "pending",
    title: { en: en.title, es: es.title },
    body: { en: en.body, es: es.body },
    updatedAt: dayTime(en.updated),
    publishedAt: dayTime(en.updated),
  };
}

/** Every launch document, stamped `now` except the policies (their files'
 * dates). Reads the launch texts; fails naming a file that is wrong. */
export function launchDocuments(now: DocumentTime): LaunchDocuments {
  const { baseCity, baseState, radiusMiles, statement } = SERVICE_AREA;
  return {
    studioSettings: {
      ...STUDIO,
      id: STUDIO_SETTINGS_ID,
      type: "studioSettings",
      serviceArea: { baseCity, baseState, radiusMiles, statement },
      updatedAt: now,
    },
    pageTexts: PAGE_TEXT_IDS.map((id) => ({
      id,
      type: "pageText",
      body: { en: readText("en", id).body, es: readText("es", id).body },
      updatedAt: now,
    })),
    policyVersions: POLICY_IDS.map(launchPolicy),
    pricingSettings: {
      ...DEFAULT_PRICING_SETTINGS,
      id: PRICING_SETTINGS_ID,
      type: "pricingSettings",
      updatedAt: now,
    },
    services: LAUNCH_SERVICES.map((service) => ({
      ...service,
      type: "service",
      updatedAt: now,
    })),
    portfolioFilters: {
      id: PORTFOLIO_FILTERS_ID,
      type: "portfolioFilters",
      filters: [
        { key: "dogs", name: { en: "Dogs", es: "Perros" } },
        {
          key: "pets-with-people",
          name: { en: "Pets with People", es: "Mascotas con personas" },
        },
        { key: "holiday", name: { en: "Holiday", es: "Fiestas" } },
        {
          key: "gotcha-day",
          name: { en: "Gotcha Day", es: "Día de adopción" },
        },
      ],
      updatedAt: now,
    },
    portfolioPhotos: FEATURED_PHOTOS.map((photo, index) => ({
      ...photo,
      type: "portfolioPhoto",
      filters: ["dogs"],
      imageVersion: "1",
      order: index + 1,
      published: true,
      bestPhoto: true,
      updatedAt: now,
    })),
  };
}
