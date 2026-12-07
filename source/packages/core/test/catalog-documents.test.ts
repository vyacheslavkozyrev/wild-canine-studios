import { describe, expect, it } from "vitest";
import {
  DEFAULT_PRICING_SETTINGS,
  LAUNCH_SERVICES,
  validatePortfolioPhotoDocument,
  validatePricingSettingsDocument,
  validateServiceDocument,
} from "../src/index";

const updatedAt = "2026-12-05T10:00:00.000Z";

const service = { ...LAUNCH_SERVICES[1], type: "service", updatedAt };

const pricing = {
  ...DEFAULT_PRICING_SETTINGS,
  id: "pricingSettings",
  type: "pricingSettings",
  updatedAt,
};

const photo = {
  id: "dog-09",
  type: "portfolioPhoto",
  imagePath: "/portfolio/dog-09.jpg",
  width: 1000,
  height: 1280,
  description: {
    en: "A husky lies in autumn leaves",
    es: "Un husky echado entre hojas de otoño",
  },
  caption: { en: "Autumn", es: "" },
  filters: ["dogs", "holiday"],
  imageVersion: "1",
  order: 1,
  published: true,
  bestPhoto: true,
  updatedAt,
};

/** `base` with the value at `path` replaced, or removed when `undefined`. */
function withField(
  base: Record<string, unknown>,
  path: readonly string[],
  value: unknown,
): Record<string, unknown> {
  const [key, ...rest] = path;
  if (key === undefined) return base;
  if (rest.length > 0) {
    const inner = base[key] as Record<string, unknown>;
    return { ...base, [key]: withField(inner, rest, value) };
  }
  if (value === undefined) {
    return Object.fromEntries(
      Object.entries(base).filter(([name]) => name !== key),
    );
  }
  return { ...base, [key]: value };
}

describe("F-07 service document", () => {
  it.each(LAUNCH_SERVICES.map((launch) => [launch.id, launch]))(
    "F-07 AC-001 accepts the launch service %s with its type",
    (_id, launch) => {
      const input = { ...launch, type: "service", updatedAt };
      expect(validateServiceDocument(input)).toEqual({
        ok: true,
        value: input,
      });
    },
  );

  it.each([
    [["type"], undefined, "required"],
    [["type"], "pricingSettings", "invalid_document_type"],
    [["updatedAt"], undefined, "required"],
    [["updatedAt"], "2026-12-05", "invalid_time"],
    [["id"], " ", "invalid_text"],
    [["name", "es"], "", "invalid_text"],
    [["description", "en"], "", "invalid_text"],
    [["sessionMinutes"], 0, "invalid_count"],
    [["photoCount"], 2.5, "invalid_count"],
    [["priceCents"], -100, "invalid_amount"],
    [["availability"], "weekends", "invalid_input"],
    [["sortOrder"], "1", "invalid_count"],
    [["active"], "yes", "invalid_input"],
  ] as const)(
    "F-07 AC-002 refuses %j = %j with %s and the path",
    (path, value, code) => {
      const result = validateServiceDocument(withField(service, path, value));
      expect(result).toEqual({ ok: false, error: { code, path } });
    },
  );
});

describe("F-07 pricing settings document", () => {
  it("F-07 AC-001 accepts the launch pricing settings with id and type", () => {
    expect(validatePricingSettingsDocument(pricing)).toEqual({
      ok: true,
      value: pricing,
    });
  });

  it.each([
    [["id"], undefined, "required"],
    [["id"], "prices", "unknown_id"],
    [["type"], undefined, "required"],
    [["type"], "service", "invalid_document_type"],
    [["updatedAt"], undefined, "required"],
    [["updatedAt"], "now", "invalid_time"],
    [["depositCents"], 20.5, "invalid_amount"],
    [["extraPhotoCents"], -1, "invalid_amount"],
    [["referralDiscountPercent"], 101, "invalid_percent"],
    [["galleryWindowDays"], 0, "invalid_days"],
    [["depositWaitHours"], 1.5, "invalid_hours"],
  ] as const)(
    "F-07 AC-002 refuses %j = %j with %s and the path",
    (path, value, code) => {
      const result = validatePricingSettingsDocument(
        withField(pricing, path, value),
      );
      expect(result).toEqual({ ok: false, error: { code, path } });
    },
  );
});

describe("F-07 portfolio photo document", () => {
  it.each([
    [[], undefined],
    [["imagePath"], "/portfolio/dog_06-final.v2.webp"],
    [["order"], 0],
    [["published"], false],
    [["bestPhoto"], false],
    [["caption"], { en: "", es: "" }],
    [["filters"], ["gotcha-day"]],
    [["sourceBookingId"], "booking-1"],
  ] as const)("F-07 AC-001 accepts %j = %j", (path, value) => {
    const input = withField(photo, path, value);
    expect(validatePortfolioPhotoDocument(input)).toEqual({
      ok: true,
      value: input,
    });
  });

  it.each([
    [["id"], undefined, "required"],
    [["id"], "  ", "required"],
    [["type"], undefined, "required"],
    [["type"], "pageText", "invalid_document_type"],
    [["imagePath"], undefined, "required"],
    [["imagePath"], "portfolio/dog-09.jpg", "invalid_url"],
    [["imagePath"], "/images/dog-09.jpg", "invalid_url"],
    [["imagePath"], "/portfolio/", "invalid_url"],
    [["imagePath"], "/portfolio/2026/dog-09.jpg", "invalid_url"],
    [["imagePath"], "/portfolio/..", "invalid_url"],
    [["imagePath"], "/portfolio/a..jpg", "invalid_url"],
    [["imagePath"], "https://example.com/portfolio/dog.jpg", "invalid_url"],
    [["width"], 0, "invalid_count"],
    [["width"], 1000.5, "invalid_count"],
    [["width"], undefined, "invalid_count"],
    [["height"], -1280, "invalid_count"],
    [["height"], "1280", "invalid_count"],
    [["description"], undefined, "required"],
    [["description", "en"], "", "required"],
    [["description", "es"], " ", "required"],
    [["order"], 1.5, "invalid_count"],
    [["published"], undefined, "required"],
    [["published"], "true", "invalid_input"],
    [["bestPhoto"], undefined, "required"],
    [["bestPhoto"], 1, "invalid_input"],
    [["updatedAt"], undefined, "required"],
    [["updatedAt"], "2026-12-05T10:00:00", "invalid_time"],
    [["imageVersion"], undefined, "required"],
    [["imageVersion"], "  ", "required"],
    [["caption"], undefined, "required"],
    [["caption", "en"], undefined, "required"],
    [["filters"], undefined, "required"],
    [["filters"], [], "required"],
    [["filters"], "dogs", "invalid_input"],
    [["filters"], ["dogs", "dogs"], "invalid_input"],
    [["order"], "1", "invalid_count"],
  ] as const)(
    "F-10 AC-001 and F-07 AC-002 refuses %j = %j with %s and the path",
    (path, value, code) => {
      const result = validatePortfolioPhotoDocument(
        withField(photo, path, value),
      );
      expect(result).toEqual({ ok: false, error: { code, path } });
    },
  );

  it("F-10 AC-001 refuses an unknown filter with the path of the entry", () => {
    expect(
      validatePortfolioPhotoDocument(
        withField(photo, ["filters"], ["dogs", "cats"]),
      ),
    ).toEqual({
      ok: false,
      error: { code: "invalid_input", path: ["filters", 1] },
    });
  });

  it("F-07 AC-002 refuses input that is not an object", () => {
    expect(validatePortfolioPhotoDocument(null)).toEqual({
      ok: false,
      error: { code: "required", path: [] },
    });
  });

  it("F-07 AC-002 never puts the refused value in the error", () => {
    const secret = "/private/a-value-that-must-not-leak.jpg";
    const result = validatePortfolioPhotoDocument(
      withField(photo, ["imagePath"], secret),
    );
    expect(JSON.stringify(result)).not.toContain(secret);
  });
});
