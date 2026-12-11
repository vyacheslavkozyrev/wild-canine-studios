import { describe, expect, it } from "vitest";
import { compile, modules, ofType, resources, type ArmTemplate } from "./bicep";

const { template, parameters } = compile();

// Cosmos DB built-in data-plane role "Cosmos DB Built-in Data Contributor".
const dataContributorRole = "00000000-0000-0000-0000-000000000002";
// Control-plane roles that would hand out account management or the account keys.
const forbiddenRoles = {
  Owner: "8e3af657-a8ff-443c-a75c-2fe8c4bcb635",
  Contributor: "b24988ac-6180-42a0-ab88-20f7382dd24c",
  "DocumentDB Account Contributor": "5bd9cd88-fe45-4216-938b-f97437e15450",
  "Cosmos DB Operator": "230815da-be43-4aae-9cb4-875f7bd000aa",
  "Cosmos DB Account Reader Role": "fbdf93bf-df7d-467e-a4d2-9458aa1360c8",
};

const identityOutput = (name: string) =>
  `[reference(resourceId('Microsoft.Resources/deployments', 'identities'), '2025-04-01').outputs.${name}.value]`;
const webPrincipal = identityOutput("webPrincipalId");
const jobsPrincipal = identityOutput("jobsPrincipalId");

const found = modules(template).find((each) => each.name === "cosmos");
if (!found) throw new Error("module cosmos not found");
const moduleParameters = found.properties?.["parameters"] as Record<
  string,
  { value?: unknown }
>;
const nested = found.properties?.["template"] as ArmTemplate & {
  variables?: Record<string, unknown>;
};
const cosmos = resources(nested);
const variables = nested.variables ?? {};

const accountType = "Microsoft.DocumentDB/databaseAccounts";
const databaseType = `${accountType}/sqlDatabases`;
const sqlRoleAssignmentType = `${accountType}/sqlRoleAssignments`;
const [account] = cosmos.filter((each) => each.type === accountType);
const databases = cosmos.filter((each) => each.type === databaseType);
const accountName =
  "take(format('{0}-cosmos-{1}-{2}', parameters('prefix'), parameters('env'), uniqueString(resourceGroup().id)), 44)";
const accountId = `resourceId('${accountType}', ${accountName})`;
const freeThroughput = "[variables('freeThroughput')]";

// Cosmos DB account names: 3–44 lowercase letters, digits and hyphens, starting with a
// letter or digit.
const accountNameRule = /^[a-z0-9][a-z0-9-]{2,43}$/;
// uniqueString() returns 13 lowercase letters and digits.
const sampleUnique = "abcdefghij234";
const prefixParameter = template.parameters?.["prefix"] as
  { maxLength?: number; minLength?: number } | undefined;
const prefixes = [
  String(parameters["prefix"]?.value),
  "a".repeat(prefixParameter?.minLength ?? 0),
  "a".repeat(prefixParameter?.maxLength ?? 0),
];

describe("F-03 Cosmos DB", () => {
  it("F-03 AC-028 F-07 AC-028 the NoSQL account is on the free tier, capped at the free 1000 RU/s, with keys off", () => {
    expect(ofType(template, accountType)).toHaveLength(1);
    expect(account?.["kind"]).toBe("GlobalDocumentDB");
    expect(variables["freeThroughput"]).toBe(1000);
    expect(account?.properties).toMatchObject({
      databaseAccountOfferType: "Standard",
      locations: [
        { locationName: "[parameters('location')]", failoverPriority: 0 },
      ],
      consistencyPolicy: { defaultConsistencyLevel: "Session" },
      enableFreeTier: true,
      capacity: { totalThroughputLimit: freeThroughput },
      disableLocalAuth: true,
    });
    expect(account?.properties?.["locations"]).toHaveLength(1);
  });

  it("F-03 AC-028 one database shares the free 1000 RU/s, manual throughput", () => {
    expect(ofType(template, databaseType)).toHaveLength(1);
    expect(databases[0]?.name).toBe(
      `[format('{0}/{1}', ${accountName}, parameters('databaseName'))]`,
    );
    expect(nested.parameters?.["databaseName"]?.defaultValue).toBe("wcs");
    expect(databases[0]?.properties).toEqual({
      resource: { id: "[parameters('databaseName')]" },
      options: { throughput: freeThroughput },
    });
  });

  it("F-07 AC-028 F-33 AC-007 the seven containers (F-33) share the database's throughput", () => {
    expect(variables["containers"]).toEqual([
      { id: "content", partitionKey: "/type" },
      { id: "portfolio", partitionKey: "/id" },
      { id: "services", partitionKey: "/type" },
      { id: "bookings", partitionKey: "/type" },
      { id: "referrers", partitionKey: "/type" },
      { id: "settings", partitionKey: "/type" },
      { id: "holidays", partitionKey: "/type" },
    ]);
    const containers = ofType(template, `${databaseType}/containers`);
    expect(containers).toHaveLength(1);
    const [container] = containers;
    expect(container?.["copy"]).toMatchObject({
      count: "[length(variables('containers'))]",
    });
    expect(container?.name).toBe(
      `[format('{0}/{1}/{2}', ${accountName}, parameters('databaseName'), variables('containers')[copyIndex()].id)]`,
    );
    // No `options`: a container with throughput of its own would bill beyond the free tier.
    expect(container?.properties).toEqual({
      resource: {
        id: "[variables('containers')[copyIndex()].id]",
        partitionKey: {
          paths: ["[variables('containers')[copyIndex()].partitionKey]"],
          kind: "Hash",
        },
      },
    });
  });

  it("F-03 AC-028 the account name is valid for Azure for every allowed prefix", () => {
    expect(account?.name).toBe(`[${accountName}]`);
    for (const prefix of prefixes) {
      const name = `${prefix}-cosmos-prod-${sampleUnique}`.slice(0, 44);
      expect(name, name).toMatch(accountNameRule);
    }
  });

  it.each([
    ["an uppercase letter", "Wcs-cosmos-abc"],
    ["an underscore", "wcs_cosmos"],
    ["a leading hyphen", "-wcs-cosmos"],
    ["two letters", "wc"],
    ["45 characters", "a".repeat(45)],
  ])("F-03 AC-028 the account name rule rejects %s", (_label, name) => {
    expect(name).not.toMatch(accountNameRule);
  });

  it("F-03 AC-029 periodic backup every 24 hours kept 48 hours, geo-redundant: the two free copies", () => {
    expect(account?.properties?.["backupPolicy"]).toEqual({
      type: "Periodic",
      periodicModeProperties: {
        backupIntervalInMinutes: 1440,
        backupRetentionIntervalInHours: 48,
        backupStorageRedundancy: "Geo",
      },
    });
  });

  it("F-03 AC-029 the backup values are valid for Azure and keep exactly the two free copies", () => {
    const periodic = (
      account?.properties?.["backupPolicy"] as {
        periodicModeProperties: {
          backupIntervalInMinutes: number;
          backupRetentionIntervalInHours: number;
        };
      }
    ).periodicModeProperties;
    const interval = periodic.backupIntervalInMinutes;
    const retentionMinutes = periodic.backupRetentionIntervalInHours * 60;
    expect(interval).toBeGreaterThanOrEqual(60);
    expect(interval).toBeLessThanOrEqual(1440);
    expect(retentionMinutes).toBeGreaterThanOrEqual(2 * interval);
    expect(retentionMinutes / interval).toBe(2);
  });

  it("F-03 AC-030 F-07 AC-029 web and jobs get the built-in data contributor role, scoped to the account", () => {
    expect(moduleParameters["dataPrincipalIds"]?.value).toEqual([
      webPrincipal,
      jobsPrincipal,
    ]);
    expect(variables["dataContributorRoleId"]).toBe(dataContributorRole);
    const assignments = ofType(template, sqlRoleAssignmentType);
    expect(assignments).toHaveLength(1);
    const [assignment] = assignments;
    expect(assignment?.["copy"]).toMatchObject({
      count: "[length(parameters('dataPrincipalIds'))]",
    });
    const principal = "parameters('dataPrincipalIds')[copyIndex()]";
    expect(assignment?.properties).toEqual({
      roleDefinitionId: `[format('{0}/sqlRoleDefinitions/{1}', ${accountId}, variables('dataContributorRoleId'))]`,
      principalId: `[${principal}]`,
      scope: `[${accountId}]`,
    });
    // Deterministic: guid() of the account, the principal and the role.
    expect(assignment?.name).toBe(
      `[format('{0}/{1}', ${accountName}, guid(${accountId}, ${principal}, variables('dataContributorRoleId')))]`,
    );
  });

  it("F-03 AC-030 no other identity has data access and no app gets a control-plane or keys role", () => {
    expect(ofType(template, `${accountType}/sqlRoleDefinitions`)).toEqual([]);
    const onAccount = ofType(
      template,
      "Microsoft.Authorization/roleAssignments",
    ).filter((each) => String(each["scope"]).includes(`'${accountType}'`));
    expect(onAccount).toEqual([]);
    const text = JSON.stringify(template).toLowerCase();
    for (const [role, id] of Object.entries(forbiddenRoles)) {
      expect(text.includes(id), role).toBe(false);
    }
  });

  it("F-03 AC-028 main.bicep exposes the endpoint and the database name", () => {
    const outputs = template["outputs"] as Record<string, { value?: unknown }>;
    const moduleOutput = (name: string) =>
      `[reference(resourceId('Microsoft.Resources/deployments', 'cosmos'), '2025-04-01').outputs.${name}.value]`;
    expect(outputs["cosmosEndpoint"]?.value).toBe(moduleOutput("endpoint"));
    expect(outputs["cosmosDatabaseName"]?.value).toBe(
      moduleOutput("databaseName"),
    );
  });
});
