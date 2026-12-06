import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { compile, infraDir, modules, type ArmTemplate } from "./bicep";

const readme = readFileSync(join(infraDir, "README.md"), "utf8");
const workflowsDir = join(infraDir, "../.github/workflows");

const { template } = compile();

// Secret names the apps reference, read from the compiled modules: the web
// `secretNames` variable and every Key Vault reference `secrets/<name>` in jobs.
function moduleTemplate(name: string): ArmTemplate {
  const found = modules(template).find((each) => each.name === name);
  if (!found) throw new Error(`module ${name} not found`);
  return found.properties?.["template"] as ArmTemplate;
}
const webSecrets = (
  moduleTemplate("web") as ArmTemplate & { variables: Record<string, unknown> }
).variables["secretNames"] as string[];
const jobsSecrets = [
  ...JSON.stringify(moduleTemplate("jobs")).matchAll(
    /secrets\/([a-z][a-z0-9-]*)/g,
  ),
].map((match) => match[1] ?? "");

const variables = readdirSync(workflowsDir)
  .filter((file) => file.endsWith(".yml"))
  .flatMap((file) => [
    ...readFileSync(join(workflowsDir, file), "utf8").matchAll(
      /\bvars\.([A-Za-z_][A-Za-z0-9_]*)/g,
    ),
  ])
  .map((match) => match[1] ?? "");

// base.test.ts already scans every file under infra/, this one included, for values
// that look like a secret. The runbook adds one rule: no subscription, tenant or client
// id pasted in (the commands read them from the CLI).
const guid =
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;

describe("F-03 infrastructure runbook", () => {
  it("F-03 AC-047 has the seven sections in order", () => {
    const sections = [...readme.matchAll(/^## (.+)$/gm)].map((m) => m[1]);
    expect(sections).toEqual([
      "Prerequisites",
      "First deployment",
      "DNS records",
      "Secrets",
      "GitHub setup",
      "Deploy and promote",
      "Costs",
    ]);
  });

  it("F-03 AC-047 names every Key Vault secret the web and jobs templates reference", () => {
    expect(webSecrets.length).toBeGreaterThan(0);
    expect(jobsSecrets.length).toBeGreaterThan(0);
    for (const name of new Set([...webSecrets, ...jobsSecrets])) {
      expect(readme, name).toContain(`\`${name}\``);
    }
  });

  it("F-03 AC-047 names every repository variable the workflows read", () => {
    expect(variables.length).toBeGreaterThan(0);
    for (const name of new Set(variables)) {
      expect(readme, name).toContain(`\`${name}\``);
    }
  });

  it("F-07 AC-030 the first deployment ends by seeding the database with the operator's Azure CLI sign-in, no key", () => {
    const firstDeployment =
      readme.split("## First deployment")[1]?.split("\n## ")[0] ?? "";
    const seed = firstDeployment.split(/^8\. \*\*Seed the database\*\*/m)[1];
    expect(seed).toBeDefined();
    expect(seed).toContain("npm run seed -w @wcs/server");
    expect(seed).toContain("COSMOS_AUTH=azure-cli");
    expect(seed).toContain('"Cosmos DB Built-in Data Contributor"');
    expect(seed).toContain("az cosmosdb sql role assignment delete");
    for (const output of ["cosmosEndpoint", "cosmosDatabaseName"]) {
      expect(seed, output).toContain(`properties.outputs.${output}.value`);
    }
    expect(seed).not.toMatch(/COSMOS_KEY=[^\s`]/);
    expect(seed).not.toMatch(/az cosmosdb keys/);
  });

  it("F-03 AC-047 contains no subscription, tenant or client id", () => {
    expect(guid.test("id 0b5c6d2e-1f3a-4b7c-9d8e-2a4f6c8e0b1d")).toBe(true);
    expect(readme).not.toMatch(guid);
  });
});
