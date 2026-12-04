import {
  DEFAULT_PRICING_SETTINGS,
  LAUNCH_SERVICES,
  validatePricingSettings,
  validateService,
  type Service,
} from "@wcs/core";
import { describe, expect, it } from "vitest";
import {
  createCatalogMock,
  createPortfolioMock,
  FEATURED_PHOTOS,
  readers,
} from "../src/index";

function service(id: string, sortOrder: number, active = true): Service {
  const base = LAUNCH_SERVICES[1];
  if (base === undefined)
    throw new Error("LAUNCH_SERVICES has no second entry");
  return { ...base, id, sortOrder, active };
}

describe("F-06 catalog reader", () => {
  it("F-06 AC-001 returns the active services and the pricing settings", async () => {
    const catalog = readers().catalog;
    expect(await catalog.activeServices()).toEqual(
      await createCatalogMock().activeServices(),
    );
    expect(await catalog.pricingSettings()).toEqual(DEFAULT_PRICING_SETTINGS);
  });

  it("F-06 AC-002 the mock returns the launch services in sort order and the default settings", async () => {
    const catalog = createCatalogMock();
    const services = await catalog.activeServices();
    expect(services.map((s) => s.id)).toEqual([
      "holiday-mini",
      "gotcha-day",
      "standard",
    ]);
    expect(await catalog.pricingSettings()).toBe(DEFAULT_PRICING_SETTINGS);
  });

  it("F-06 AC-002 leaves an inactive service out and sorts the rest", async () => {
    const catalog = createCatalogMock([
      service("c", 3),
      service("off", 1, false),
      service("a", 1),
      service("b", 2),
    ]);
    const services = await catalog.activeServices();
    expect(services.map((s) => s.id)).toEqual(["a", "b", "c"]);
  });

  it("F-06 AC-002 does not reorder the list it was given", async () => {
    const given = [service("b", 2), service("a", 1)];
    await createCatalogMock(given).activeServices();
    expect(given.map((s) => s.id)).toEqual(["b", "a"]);
  });

  it("F-06 AC-002 returns an empty list when no service is active", async () => {
    const catalog = createCatalogMock([service("off", 1, false)]);
    expect(await catalog.activeServices()).toEqual([]);
  });

  it("F-06 AC-002 every service and the settings it returns pass core's validation", async () => {
    const catalog = readers().catalog;
    const settings = await catalog.pricingSettings();
    expect(validatePricingSettings(settings).ok).toBe(true);
    const services = await catalog.activeServices();
    expect(services.length).toBeGreaterThan(0);
    for (const s of services) {
      expect(validateService(s, settings)).toEqual({ ok: true, value: s });
    }
  });
});

describe("F-06 portfolio reader", () => {
  it("F-06 AC-001 returns the best photos with id, image path, size and descriptions", async () => {
    const photos = await readers().portfolio.featuredPhotos();
    expect(photos).toEqual(FEATURED_PHOTOS);
    for (const photo of photos) {
      expect(Object.keys(photo).sort()).toEqual([
        "description",
        "height",
        "id",
        "imagePath",
        "width",
      ]);
      expect(photo.imagePath).toMatch(/^\/portfolio\/[a-z0-9-]+\.jpg$/);
      expect(Number.isSafeInteger(photo.width) && photo.width > 0).toBe(true);
      expect(Number.isSafeInteger(photo.height) && photo.height > 0).toBe(true);
    }
  });

  it("F-06 AC-003 the mock returns 6 photos with distinct ids", async () => {
    const photos = await createPortfolioMock().featuredPhotos();
    expect(photos).toHaveLength(6);
    expect(new Set(photos.map((p) => p.id)).size).toBe(6);
  });

  it("F-06 AC-003 every photo has a non-empty description in both languages that differs between them", async () => {
    const photos = await createPortfolioMock().featuredPhotos();
    for (const { description } of photos) {
      expect(description.en.trim()).not.toBe("");
      expect(description.es.trim()).not.toBe("");
      expect(description.es).not.toBe(description.en);
    }
  });

  it("F-06 AC-003 returns the photos it was given, in their order", async () => {
    const [first, second] = FEATURED_PHOTOS;
    if (first === undefined || second === undefined) {
      throw new Error("FEATURED_PHOTOS has fewer than two photos");
    }
    const portfolio = createPortfolioMock([second, first]);
    expect(await portfolio.featuredPhotos()).toEqual([second, first]);
    expect(await createPortfolioMock([]).featuredPhotos()).toEqual([]);
  });
});

describe("F-06 readers()", () => {
  it("F-06 AC-001 gives the same readers on every call", () => {
    expect(readers()).toBe(readers());
  });
});
