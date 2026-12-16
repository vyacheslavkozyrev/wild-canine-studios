import { describe, expect, it } from "vitest";
import {
  compile,
  modules,
  ofType,
  resources,
  type ArmResource,
  type ArmTemplate,
} from "./bicep";

const { template, parameters } = compile();

// Built-in role definition ids.
const blobContributorRole = "ba92f5b4-2d11-453d-a403-e96b0029c9fe"; // Storage Blob Data Contributor
const queueContributorRole = "974c5e8b-45b9-4653-ba55-5f855dd0fb88"; // Storage Queue Data Contributor
// Roles that would hand out ownership, management or the account keys.
const forbiddenRoles = {
  Owner: "8e3af657-a8ff-443c-a75c-2fe8c4bcb635",
  Contributor: "b24988ac-6180-42a0-ab88-20f7382dd24c",
  "User Access Administrator": "18d7d88d-d35e-4fb5-a5c3-7773c20a72d9",
  "Storage Account Contributor": "17d1049b-9a84-46fb-8f53-869881c3d3ab",
  "Storage Account Key Operator Service Role":
    "81a9662b-bebf-436f-a333-f67b29880f12",
  "Storage Blob Data Owner": "b7e6dc6d-f1e8-4753-8033-0f276bb0955b",
};

const queueSenderRole = "c6a89b2d-59bc-44d0-9896-0f6e12d7b80a"; // Storage Queue Data Message Sender
const identityOutput = (name: string) =>
  `[reference(resourceId('Microsoft.Resources/deployments', 'identities'), '2025-04-01').outputs.${name}.value]`;
const webPrincipal = identityOutput("webPrincipalId");
const jobsPrincipal = identityOutput("jobsPrincipalId");

const found = modules(template).find((each) => each.name === "storage");
if (!found) throw new Error("module storage not found");
const moduleParameters = found.properties?.["parameters"] as Record<
  string,
  { value?: unknown }
>;
const nested = found.properties?.["template"] as ArmTemplate & {
  variables?: Record<string, unknown>;
};
const storage = resources(nested);
const variables = nested.variables ?? {};

const accountType = "Microsoft.Storage/storageAccounts";
const containerType = `${accountType}/blobServices/containers`;
const queueType = `${accountType}/queueServices/queues`;
const roleAssignmentType = "Microsoft.Authorization/roleAssignments";
const [account] = storage.filter((each) => each.type === accountType);
const [blobService] = storage.filter(
  (each) => each.type === `${accountType}/blobServices`,
);
const assignments = storage.filter((each) => each.type === roleAssignmentType);

function roleOf(assignment: ArmResource): string {
  const id = String(assignment.properties?.["roleDefinitionId"]);
  const variable = /variables\('(\w+)'\)/.exec(id)?.[1] ?? "";
  return String(variables[variable] ?? id);
}

// A deterministic assignment name: guid() of the scope, the principal and the role.
function expectedName(
  assignment: ArmResource,
  principal: string,
  roleVariable: string,
): string {
  const scope = String(assignment["scope"]).replace(/^\[(.*)\]$/, "$1");
  return `[guid(${scope}, ${principal}, variables('${roleVariable}'))]`;
}

// Storage account names: 3–24 lowercase letters and digits.
const accountNameRule = /^[a-z0-9]{3,24}$/;
// uniqueString() returns 13 lowercase letters and digits.
const sampleUnique = "abcdefghij234";
const prefixParameter = template.parameters?.["prefix"] as
  { maxLength?: number; minLength?: number } | undefined;
const prefixes = [
  String(parameters["prefix"]?.value),
  "a".repeat(prefixParameter?.minLength ?? 0),
  "a".repeat(prefixParameter?.maxLength ?? 0),
];

describe("F-03 Storage", () => {
  it("F-03 AC-023 the account has the five private containers and public blob access off", () => {
    expect(storage.filter((each) => each.type === accountType)).toHaveLength(1);
    expect(account?.properties).toMatchObject({ allowBlobPublicAccess: false });
    expect(variables["containerNames"]).toEqual([
      "originals",
      "previews",
      "deliveries",
      "portfolio",
      "agreements",
    ]);
    const containers = storage.filter((each) => each.type === containerType);
    expect(containers).toHaveLength(1);
    expect(containers[0]?.["copy"]).toMatchObject({
      count: "[length(variables('containerNames'))]",
    });
    expect(containers[0]?.name).toMatch(
      /'default', variables\('containerNames'\)\[copyIndex\(\)\]\)\]$/,
    );
    expect(containers[0]?.properties).toEqual({ publicAccess: "None" });
  });

  it("F-03 AC-024 the account is HTTPS only, TLS 1.2 at least, with shared key access off", () => {
    expect(account?.["kind"]).toBe("StorageV2");
    expect(account?.["sku"]).toEqual({ name: "Standard_LRS" });
    expect(account?.properties).toMatchObject({
      supportsHttpsTrafficOnly: true,
      minimumTlsVersion: "TLS1_2",
      allowSharedKeyAccess: false,
    });
  });

  it("F-03 AC-024 the account name is valid for Azure for every allowed prefix", () => {
    expect(account?.name).toBe(
      "[take(format('{0}st{1}{2}', parameters('prefix'), parameters('env'), uniqueString(resourceGroup().id)), 24)]",
    );
    for (const prefix of prefixes) {
      const name = `${prefix}stprod${sampleUnique}`.slice(0, 24);
      expect(name, name).toMatch(accountNameRule);
    }
  });

  it("F-03 AC-025 blob and container soft delete keep deleted data for softDeleteDays, 7 by default", () => {
    expect(nested.parameters?.["softDeleteDays"]).toMatchObject({
      type: "int",
      defaultValue: 7,
    });
    const retention = { enabled: true, days: "[parameters('softDeleteDays')]" };
    expect(blobService?.properties).toMatchObject({
      deleteRetentionPolicy: retention,
      containerDeleteRetentionPolicy: retention,
    });
  });

  it("F-03 AC-026 web and jobs get Storage Blob Data Contributor and jobs also Storage Queue Data Contributor, on the account", () => {
    expect(moduleParameters["blobPrincipalIds"]?.value).toEqual([
      webPrincipal,
      jobsPrincipal,
    ]);
    expect(moduleParameters["queuePrincipalId"]?.value).toBe(jobsPrincipal);
    expect(assignments).toHaveLength(3);
    const [blob, queue] = [blobContributorRole, queueContributorRole].map(
      (role) => assignments.find((each) => roleOf(each) === role),
    );
    expect(blob?.["copy"]).toMatchObject({
      count: "[length(parameters('blobPrincipalIds'))]",
    });
    expect(queue?.["copy"]).toBeUndefined();
    const cases = [
      [
        blob,
        "parameters('blobPrincipalIds')[copyIndex()]",
        "blobContributorRoleId",
      ],
      [queue, "parameters('queuePrincipalId')", "queueContributorRoleId"],
    ] as const;
    for (const [assignment, principal, roleVariable] of cases) {
      if (!assignment) throw new Error(`${roleVariable} not assigned`);
      expect(assignment["scope"]).toContain(accountType);
      expect(assignment.properties).toMatchObject({
        principalId: `[${principal}]`,
        principalType: "ServicePrincipal",
      });
      expect(assignment.name).toBe(
        expectedName(assignment, principal, roleVariable),
      );
    }
  });

  it("F-15 AC-024 the account has the release-copies queue and its poison queue", () => {
    expect(variables["queueNames"]).toEqual(
      expect.arrayContaining(["release-copies", "release-copies-poison"]),
    );
    const queues = storage.filter((each) => each.type === queueType);
    expect(queues).toHaveLength(1);
    expect(queues[0]?.["copy"]).toMatchObject({
      count: "[length(variables('queueNames'))]",
    });
    expect(queues[0]?.name).toMatch(
      /'default', variables\('queueNames'\)\[copyIndex\(\)\]\)\]$/,
    );
    const exposed = nested["outputs"] as Record<string, unknown>;
    expect(exposed).toHaveProperty("queueEndpoint");
  });

  it("F-17 AC-028 the account has the photo-previews queue and its poison queue", () => {
    expect(variables["queueNames"]).toEqual([
      "release-copies",
      "release-copies-poison",
      "photo-previews",
      "photo-previews-poison",
      "delivery-zip",
      "delivery-zip-poison",
    ]);
  });

  it("F-17 AC-028 the blob service allows block uploads from the site's own origin only, with a short max age", () => {
    const rules = (
      blobService?.properties?.["cors"] as {
        corsRules: Record<string, unknown>[];
      }
    ).corsRules;
    expect(rules).toHaveLength(1);
    const [rule] = rules;
    expect(rule?.["allowedOrigins"]).toEqual([
      "[format('https://{0}', parameters('domain'))]",
      "[format('https://www.{0}', parameters('domain'))]",
    ]);
    expect(moduleParameters["domain"]?.value).toBe("[parameters('domain')]");
    expect(rule?.["allowedMethods"]).toEqual(["PUT", "OPTIONS"]);
    expect(rule?.["allowedHeaders"]).toEqual([
      "content-type",
      "x-ms-blob-content-type",
      "x-ms-blob-type",
      "x-ms-version",
      "x-ms-date",
      "x-ms-client-request-id",
    ]);
    expect(JSON.stringify(rule)).not.toContain("*");
    expect(rule?.["maxAgeInSeconds"]).toBeLessThanOrEqual(600);
  });

  it("F-15 AC-024 web only sends queue messages: Storage Queue Data Message Sender on the account", () => {
    expect(moduleParameters["queueSenderPrincipalId"]?.value).toBe(
      webPrincipal,
    );
    const sender = assignments.find((each) => roleOf(each) === queueSenderRole);
    if (!sender) throw new Error("queue sender role not assigned");
    expect(sender["copy"]).toBeUndefined();
    expect(sender["scope"]).toContain(accountType);
    expect(sender.properties).toMatchObject({
      principalId: "[parameters('queueSenderPrincipalId')]",
      principalType: "ServicePrincipal",
    });
    expect(sender.name).toBe(
      expectedName(
        sender,
        "parameters('queueSenderPrincipalId')",
        "queueSenderRoleId",
      ),
    );
  });

  it("F-03 AC-026 no role assignment outside the jobs host grants an owner, management or account-key role", () => {
    const jobs = modules(template).find((each) => each.name === "jobs");
    const text = JSON.stringify(template).replace(JSON.stringify(jobs), "");
    for (const [role, id] of Object.entries(forbiddenRoles)) {
      expect(text.includes(id), role).toBe(false);
    }
    const host = resources(jobs?.properties?.["template"] as ArmTemplate);
    const onAccount = ofType(template, roleAssignmentType).filter((each) =>
      String(each["scope"]).includes(`'${accountType}'`),
    );
    expect(onAccount.filter((x) => !host.includes(x))).toEqual(assignments);
  });

  it("F-03 AC-023 main.bicep exposes the account name and blob endpoint", () => {
    const outputs = template["outputs"] as Record<string, unknown>;
    expect(outputs).toHaveProperty("storageAccountName");
    expect(outputs).toHaveProperty("storageBlobEndpoint");
  });
});
