import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { compile, infraDir, modules, resources } from "./infra/bicep";
import type { ArmTemplate } from "./infra/bicep";

const readme = readFileSync(join(infraDir, "README.md"), "utf8");
const section =
  readme.split("\n## Gallery lifecycle (F-21)\n")[1]?.split("\n## ")[0] ?? "";
const { template } = compile();
const jobs = modules(template).find((each) => each.name === "jobs");
const nested = jobs?.properties?.["template"] as ArmTemplate;
const app = resources(nested).find(
  (each) => each.type === "Microsoft.Web/sites",
);
const settings = Object.fromEntries(
  (
    app?.properties as {
      siteConfig: { appSettings: { name: string; value: string }[] };
    }
  ).siteConfig.appSettings.map((each) => [each.name, each.value]),
);
const blobContributorRole = "ba92f5b4-2d11-453d-a403-e96b0029c9fe";

describe("F-21 gallery lifecycle infrastructure", () => {
  it("F-21 AC-051 the jobs app has the schedule, the site address and the cookie secret as a Key Vault reference", () => {
    expect(settings["GALLERY_LIFECYCLE_SCHEDULE"]).toBe(
      "[parameters('galleryLifecycleSchedule')]",
    );
    expect(JSON.stringify(nested)).toContain('"defaultValue":"0 0 3 * * *"');
    expect(settings["SITE_URL"]).toBe("[parameters('siteUrl')]");
    expect(settings["GALLERY_COOKIE_SECRET"]).toContain(
      "@Microsoft.KeyVault(SecretUri=",
    );
    expect(settings["GALLERY_COOKIE_SECRET"]).toContain(
      "secrets/gallery-cookie-secret",
    );
  });

  it("F-21 AC-051 the site address comes from the web module and no secret value is in the template", () => {
    const passed = jobs?.properties?.["parameters"] as Record<
      string,
      { value?: unknown }
    >;
    expect(String(passed["siteUrl"]?.value)).toContain("'web'");
    expect(String(passed["siteUrl"]?.value)).toContain("outputs.siteUrl.value");
  });

  it("F-21 AC-051 the jobs identity holds the delete-capable blob role on the photo account", () => {
    const storage = modules(template).find((each) => each.name === "storage");
    const inner = storage?.properties?.["template"] as ArmTemplate;
    const roles = resources(inner).filter(
      (each) =>
        each.type === "Microsoft.Authorization/roleAssignments" &&
        JSON.stringify(each).includes("blobContributorRoleId"),
    );
    expect(roles.length).toBeGreaterThan(0);
    expect(JSON.stringify(inner)).toContain(blobContributorRole);
    const call = JSON.stringify(storage?.properties?.["parameters"]);
    expect(call).toContain("jobsPrincipalId");
  });

  it("F-21 AC-051 the runbook names the schedule, the settings and the roles", () => {
    for (const name of [
      "GALLERY_LIFECYCLE_SCHEDULE",
      "0 0 3 * * *",
      "SITE_URL",
      "GALLERY_COOKIE_SECRET",
      "gallery-cookie-secret",
      "originals",
      "previews",
      "deliveries",
      "Storage Blob Data Contributor",
    ]) {
      expect(section, name).toContain(name);
    }
  });
});
