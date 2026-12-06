import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  compile,
  infraDir,
  infraFiles,
  modules,
  ofType,
  resources,
  type ArmTemplate,
} from "./bicep";

const { template, lint, parameters } = compile();

const fromLocation = "[parameters('location')]";
const fromPrefix = "[parameters('prefix')]";
// Communication Services resources exist only in the 'global' location (their data
// location is set apart); every other resource takes the location parameter.
const globalTypes = new Set([
  "Microsoft.Communication/emailServices",
  "Microsoft.Communication/emailServices/domains",
  "Microsoft.Communication/communicationServices",
]);
// Cost budgets have no location at all: their module takes none.
const budgetType = "Microsoft.Consumption/budgets";
const noLocationModules = new Set(["email", "budget"]);

// Values that look like a secret: keys, tokens, connection strings, private keys.
// Built from parts so this file is not itself flagged by a secret scanner.
const secretPatterns: RegExp[] = [
  new RegExp(["sk", "rk", "pk"].map((p) => `${p}_(live|test)_`).join("|")),
  new RegExp("wh" + "sec_"),
  /AccountKey=|SharedAccessSignature=|SharedAccessKey=|sig=[A-Za-z0-9%]/i,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
  /(password|secret|token|apikey|api_key)\s*[:=]\s*['"][^'"]+['"]/i,
];
// A long base64 run (a key or a token), unless it is letter-only words joined by "/":
// that is a resource type path such as Microsoft.Storage/storageAccounts/blobServices.
const base64Run = /[A-Za-z0-9+/]{40,}={0,2}/g;
const typePath = /^[A-Za-z]+(\/[A-Za-z]+)+$/;

function secretsIn(text: string): string[] {
  const found = secretPatterns
    .filter((pattern) => pattern.test(text))
    .map((pattern) => pattern.source);
  const runs = text.match(base64Run) ?? [];
  if (runs.some((run) => !typePath.test(run))) found.push(base64Run.source);
  return found;
}

describe("F-03 infrastructure base", () => {
  it("F-03 AC-010 main.bicep compiles and the linter reports no warning or error", () => {
    expect(lint).toEqual([]);
    expect(template.parameters?.["location"]?.type).toBe("string");
    expect(template.parameters?.["prefix"]?.type).toBe("string");
  });

  it("F-03 AC-010 every module receives the location and prefix of main.bicep", () => {
    const all = modules(template);
    expect(all.map((module) => module.name)).toEqual(
      expect.arrayContaining(["identities", "monitoring"]),
    );
    for (const module of all) {
      const passed = module.properties?.["parameters"] as Record<
        string,
        { value?: unknown }
      >;
      // The email (global) and budget (no location) modules take no location.
      const location = noLocationModules.has(module.name)
        ? undefined
        : fromLocation;
      expect(passed["location"]?.value, module.name).toBe(location);
      expect(passed["prefix"]?.value, module.name).toBe(fromPrefix);
    }
  });

  it("F-03 AC-010 every resource takes its location from the location parameter and its name from the prefix", () => {
    const all = resources(template);
    expect(all.length).toBeGreaterThanOrEqual(3);
    for (const resource of all) {
      if (resource.type === budgetType) {
        expect(resource, resource.type).not.toHaveProperty("location");
        expect(resource.name, resource.type).toContain("parameters('prefix')");
      } else if ("location" in resource) {
        const location = globalTypes.has(resource.type)
          ? "global"
          : fromLocation;
        expect(resource.location, resource.type).toBe(location);
        expect(resource.name, resource.type).toContain("parameters('prefix')");
      }
    }
  });

  it("F-03 AC-010 creates the user-assigned identities for web and jobs", () => {
    const identities = ofType(
      template,
      "Microsoft.ManagedIdentity/userAssignedIdentities",
    );
    expect(identities.map((identity) => identity.name).sort()).toEqual([
      "[format('{0}-id-jobs', parameters('prefix'))]",
      "[format('{0}-id-web', parameters('prefix'))]",
    ]);
    expect(identities.every((i) => i.location === fromLocation)).toBe(true);
  });

  it("F-03 AC-011 secure parameters have no default value", () => {
    const nested = modules(template).map(
      (module) => module.properties?.["template"] as ArmTemplate,
    );
    for (const each of [template, ...nested]) {
      for (const [name, parameter] of Object.entries(each.parameters ?? {})) {
        if (/^secure(string|object)$/i.test(parameter.type)) {
          expect(parameter, name).not.toHaveProperty("defaultValue");
        }
      }
    }
  });

  it("F-03 AC-011 no file in infra/ contains a secret-like value", () => {
    const files = infraFiles();
    expect(files).toEqual(expect.arrayContaining(["main.bicep"]));
    for (const file of files) {
      const text = readFileSync(join(infraDir, file), "utf8");
      expect(secretsIn(text), file).toEqual([]);
    }
  });

  it.each([
    ["a Stripe secret key", ["sk", "live", "a1B2c3D4e5F6g7H8"].join("_")],
    ["a webhook secret", "wh" + "sec_" + "a1B2c3D4e5F6g7H8"],
    ["a storage connection string", "AccountKey" + "=abc"],
    ["a password value", "password = 'hunter2'"],
    ["a long base64 value", "QUJD".repeat(12)],
    ["a base64 value with slashes", "QUJD/".repeat(8) + "a1+b2c3d4=="],
    ["a base64 value of letters and slashes", "QUJD/".repeat(9) + "=="],
  ])("F-03 AC-011 the secret scan flags %s", (_label, text) => {
    expect(secretsIn(text)).not.toEqual([]);
  });

  it.each([
    [
      "a nested resource type",
      "Microsoft.Storage/storageAccounts/blobServices/containers",
    ],
    [
      "a Cosmos DB container type",
      "Microsoft.DocumentDB/databaseAccounts/sqlDatabases/containers",
    ],
  ])("F-03 AC-011 the secret scan passes %s", (_label, text) => {
    expect(secretsIn(text)).toEqual([]);
  });

  it("F-03 AC-011 the parameter file holds only names, the region, the domain, the alert email, the budget start, identifiers and the two DNS switches; F-08 AC-046 no admin account", () => {
    const shapes: Record<string, RegExp> = {
      location: /^[a-z0-9]+$/,
      prefix: /^[a-z][a-z0-9]{2,11}$/,
      domain: /^[a-z0-9-]+(\.[a-z0-9-]+)+$/,
      alertEmail: /^[^@\s]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/,
      budgetStartDate: /^20\d\d-(0[1-9]|1[0-2])-01$/,
      customDomains: /^(off|added|bound)$/,
      linkEmailDomain: /^(true|false)$/,
      // F-08 AC-046: the Google client id, empty until the owner sets it. The admin account
      // (adminEmail) is not allowed here: it comes from a repository secret, never committed.
      authGoogleId: /^([0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com)?$/,
    };
    expect(Object.keys(parameters).sort()).toEqual(Object.keys(shapes).sort());
    for (const [name, { value }] of Object.entries(parameters)) {
      expect(String(value), name).toMatch(shapes[name] ?? /^$/);
    }
    expect(parameters["customDomains"]?.value).toBe("off");
    expect(parameters["linkEmailDomain"]?.value).toBe(false);
    expect(parameters["location"]?.value).toBe("northcentralus");
    expect(parameters["domain"]?.value).toBe("wildcaninestudios.com");
  });

  it("F-03 AC-012 the production parameter file sets every required parameter and no unknown one", () => {
    const declared = template.parameters ?? {};
    const required = Object.entries(declared)
      .filter(([, parameter]) => !("defaultValue" in parameter))
      .map(([name]) => name);
    for (const name of required) {
      expect(parameters, name).toHaveProperty(name);
    }
    for (const name of Object.keys(parameters)) {
      expect(declared, name).toHaveProperty(name);
    }
  });

  it("F-03 AC-013 the Log Analytics workspace keeps 30 days and caps ingestion at 0.15 GB a day", () => {
    const workspaces = ofType(
      template,
      "Microsoft.OperationalInsights/workspaces",
    );
    expect(workspaces).toHaveLength(1);
    // 0.15 GB a day stays inside the free 5 GB a month; 31 days are included.
    expect(workspaces[0]?.properties).toMatchObject({
      sku: { name: "PerGB2018" },
      retentionInDays: 30,
      workspaceCapping: { dailyQuotaGb: "[json('0.15')]" },
    });
  });
});
