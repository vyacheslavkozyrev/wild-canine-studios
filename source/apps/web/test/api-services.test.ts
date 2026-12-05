// @vitest-environment node
import { DEFAULT_PRICING_SETTINGS, LAUNCH_SERVICES } from "@wcs/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { contentJson } from "../app/api/public-endpoint";
import * as route from "../app/api/services/route";
import { setContentRepositories } from "../site/content";
import {
  failingRead,
  setCatalogContent,
  setLaunchContent,
} from "./content-helpers";

afterEach(async () => {
  vi.restoreAllMocks();
  await setLaunchContent();
});

const SERVICE_FIELDS = [
  "availability",
  "description",
  "id",
  "name",
  "photoCount",
  "priceCents",
  "sessionMinutes",
];
const SETTINGS_FIELDS = [
  "deliveryDays",
  "depositCents",
  "extraPhotoCents",
  "referralDiscountPercent",
];

interface ServicesBody {
  services: Record<string, unknown>[];
  settings: Record<string, unknown>;
}

async function body(): Promise<ServicesBody> {
  return (await (await route.GET()).json()) as ServicesBody;
}

describe("F-06 GET /api/services", () => {
  it("F-06 AC-004 answers 200 with JSON", async () => {
    const response = await route.GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/^application\/json/);
  });

  it("F-07 AC-021 F-06 AC-004 returns the active services and the four settings of the repositories", async () => {
    const services = LAUNCH_SERVICES.filter((s) => s.active);
    const settings = DEFAULT_PRICING_SETTINGS;
    expect(await body()).toEqual({
      services: services.map((s) => ({
        id: s.id,
        name: s.name,
        description: s.description,
        sessionMinutes: s.sessionMinutes,
        photoCount: s.photoCount,
        priceCents: s.priceCents,
        availability: s.availability,
      })),
      settings: {
        depositCents: settings.depositCents,
        extraPhotoCents: settings.extraPhotoCents,
        referralDiscountPercent: settings.referralDiscountPercent,
        deliveryDays: settings.deliveryDays,
      },
    });
  });

  it("F-07 AC-021 F-06 AC-004 follows the repositories: other services and settings give another answer, inactive ones left out", async () => {
    const [first, second] = LAUNCH_SERVICES;
    if (!first || !second)
      throw new Error("the launch catalog has two services");
    await setCatalogContent({
      services: [
        { ...first, priceCents: 12_345, sortOrder: 2 },
        { ...second, active: false },
      ],
      pricing: {
        ...DEFAULT_PRICING_SETTINGS,
        depositCents: 3_000,
        deliveryDays: 9,
      },
    });
    const result = await body();
    expect(result.services.map((s) => s.id)).toEqual([first.id]);
    expect(result.services[0]?.["priceCents"]).toBe(12_345);
    expect(result.settings["depositCents"]).toBe(3_000);
    expect(result.settings["deliveryDays"]).toBe(9);
  });

  it.each([
    ["services", "unavailable"],
    ["pricingSettings", "invalid_document"],
  ] as const)(
    "F-07 AC-022 answers 503 with the code and no detail when the %s read is %s",
    async (repository, code) => {
      const launch = await setLaunchContent();
      setContentRepositories({ ...launch, ...failingRead(repository, code) });
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      const response = await route.GET();
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ error: code });
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(log).toHaveBeenCalledWith(expect.stringContaining(code));
    },
  );

  it("F-07 AC-022 lets an error other than a failed read through, not a 503", async () => {
    await expect(
      contentJson(() => Promise.reject(new Error("a bug"))),
    ).rejects.toThrow("a bug");
  });

  it("F-06 AC-005 contains no field other than those of AC-004", async () => {
    const result = await body();
    expect(Object.keys(result).sort()).toEqual(["services", "settings"]);
    expect(Object.keys(result.settings).sort()).toEqual(SETTINGS_FIELDS);
    expect(result.services.length).toBeGreaterThan(0);
    for (const service of result.services) {
      expect(Object.keys(service).sort()).toEqual(SERVICE_FIELDS);
      expect(Object.keys(service["name"] as object).sort()).toEqual([
        "en",
        "es",
      ]);
      expect(Object.keys(service["description"] as object).sort()).toEqual([
        "en",
        "es",
      ]);
    }
  });

  it("F-06 AC-005 sends a Cache-Control header a browser may cache", async () => {
    const header = (await route.GET()).headers.get("cache-control") ?? "";
    expect(header).toMatch(/\bpublic\b/);
    expect(header).toMatch(/\bmax-age=[1-9]\d*/);
    expect(header).not.toMatch(/no-store|no-cache|private/);
  });

  it.each(["POST", "PUT", "PATCH", "DELETE", "OPTIONS"] as const)(
    "F-06 AC-005 answers %s with 405, allowing GET and HEAD",
    (method) => {
      const response = route[method]();
      expect(response.status).toBe(405);
      expect(response.headers.get("allow")).toBe("GET, HEAD");
    },
  );

  it("F-06 AC-005 leaves HEAD to Next.js, which answers it from GET", () => {
    expect(Object.keys(route).sort()).toEqual([
      "DELETE",
      "GET",
      "OPTIONS",
      "PATCH",
      "POST",
      "PUT",
    ]);
  });
});
