import { z } from "zod";
import type { DocumentTime } from "./content-documents";
import { documentTime, documentType, missingOr, text } from "./document-schema";
import type { Id, LocalizedText, PricingSettings, Service } from "./entities";
import { pricingSettingsSchema } from "./pricing";
import type { Result } from "./result";
import { serviceSchema } from "./services";
import { isPositiveWhole, parseWith } from "./validate";

// The catalog and portfolio documents of F-07 (architecture decision 30). The
// service and pricing settings documents are the F-04 schemas with the
// document's `type` and `updatedAt`. An error names the field in its path and
// a code, never the value.

/** The id of the one pricing settings document. */
export const PRICING_SETTINGS_ID = "pricingSettings";

export interface ServiceDocument extends Service {
  readonly type: "service";
  readonly updatedAt: DocumentTime;
}

export interface PricingSettingsDocument extends PricingSettings {
  readonly id: typeof PRICING_SETTINGS_ID;
  readonly type: "pricingSettings";
  readonly updatedAt: DocumentTime;
}

/** The record of a portfolio photo; the image stays a file (F-07 D6). */
export interface PortfolioPhotoDocument {
  readonly id: Id;
  readonly type: "portfolioPhoto";
  /** The image's path under the web app's public folder: `/portfolio/…`. */
  readonly imagePath: string;
  /** In pixels. */
  readonly width: number;
  /** In pixels. */
  readonly height: number;
  readonly description: LocalizedText;
  /** The position among the photos, lowest first. */
  readonly order: number;
  readonly published: boolean;
  /** Shown on the home page while published (F-06 D1). */
  readonly bestPhoto: boolean;
  readonly updatedAt: DocumentTime;
}

/** A file name directly under `/portfolio/`, never a folder or `..`. */
const IMAGE_PATH = /^\/portfolio\/[A-Za-z0-9_-][A-Za-z0-9._-]*$/;

const pixels = z.custom<number>(isPositiveWhole, "invalid_count");
const flag = z.boolean({ error: missingOr("invalid_input") });

export const serviceDocumentSchema = serviceSchema.extend({
  type: documentType("service"),
  updatedAt: documentTime,
});

export const pricingSettingsDocumentSchema = pricingSettingsSchema.extend({
  id: z.literal(PRICING_SETTINGS_ID, { error: missingOr("unknown_id") }),
  type: documentType("pricingSettings"),
  updatedAt: documentTime,
});

export const portfolioPhotoDocumentSchema = z.object(
  {
    id: text,
    type: documentType("portfolioPhoto"),
    imagePath: z
      .string("required")
      .regex(IMAGE_PATH, "invalid_url")
      .refine((value) => !value.includes(".."), "invalid_url"),
    width: pixels,
    height: pixels,
    description: z.object({ en: text, es: text }, "required"),
    order: z.custom<number>(Number.isSafeInteger, "invalid_count"),
    published: flag,
    bestPhoto: flag,
    updatedAt: documentTime,
  },
  "required",
);

/**
 * Checks the shape of a service document. Its price against the deposit
 * depends on the pricing settings, so a change also passes `validateService`.
 */
export function validateServiceDocument(
  input: unknown,
): Result<ServiceDocument> {
  return parseWith(serviceDocumentSchema, input);
}

export function validatePricingSettingsDocument(
  input: unknown,
): Result<PricingSettingsDocument> {
  return parseWith(pricingSettingsDocumentSchema, input);
}

export function validatePortfolioPhotoDocument(
  input: unknown,
): Result<PortfolioPhotoDocument> {
  return parseWith(portfolioPhotoDocumentSchema, input);
}
