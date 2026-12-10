import { describe, expect, it } from "vitest";
import {
  compile,
  modules,
  resources,
  type ArmResource,
  type ArmTemplate,
} from "./bicep";

const { template, parameters } = compile();

// Built-in role definition ids.
const secretsUserRole = "4633458b-17de-408a-b874-0445c86b69e6"; // Key Vault Secrets User
const acrPullRole = "7f951dda-4ed3-4680-a7ca-43fe172d538d"; // AcrPull

const identityOutput = (name: string) =>
  `[reference(resourceId('Microsoft.Resources/deployments', 'identities'), '2025-04-01').outputs.${name}.value]`;
const webPrincipal = identityOutput("webPrincipalId");
const jobsPrincipal = identityOutput("jobsPrincipalId");

interface Module {
  parameters: Record<string, { value?: unknown }>;
  template: ArmTemplate & { variables?: Record<string, unknown> };
  resources: ArmResource[];
}

function module(name: string): Module {
  const found = modules(template).find((each) => each.name === name);
  if (!found) throw new Error(`module ${name} not found`);
  const nested = found.properties?.["template"] as Module["template"];
  return {
    parameters: found.properties?.["parameters"] as Module["parameters"],
    template: nested,
    resources: resources(nested),
  };
}

const roleAssignmentType = "Microsoft.Authorization/roleAssignments";

// The role definition GUID a role assignment of the module grants.
function roleOf(owner: Module, assignment: ArmResource): string {
  const id = assignment.properties?.["roleDefinitionId"];
  const variable = /variables\('(\w+)'\)/.exec(String(id))?.[1] ?? "";
  return String(owner.template.variables?.[variable] ?? id);
}

function roleAssignments(owner: Module): ArmResource[] {
  return owner.resources.filter((each) => each.type === roleAssignmentType);
}

// A deterministic assignment name: guid() of the scope, the principal and the role,
// so a redeploy updates the same assignment instead of failing on a duplicate.
function expectedName(
  assignment: ArmResource,
  principal: string,
  roleVariable: string,
): string {
  const scope = String(assignment["scope"]).replace(/^\[(.*)\]$/, "$1");
  return `[guid(${scope}, ${principal}, variables('${roleVariable}'))]`;
}

function onScope(type: string): ArmResource[] {
  return resources(template).filter(
    (each) =>
      each.type === roleAssignmentType && String(each["scope"]).includes(type),
  );
}

// Azure name rules. Key Vault: 3–24 letters, digits and single hyphens, starting with a
// letter and ending with a letter or digit. Container Registry: 5–50 letters and digits.
const vaultNameRule = /^[a-z](?:[a-z0-9]|-(?=[a-z0-9]))*$/;
const registryNameRule = /^[a-z0-9]{5,50}$/;
// uniqueString() returns 13 lowercase letters and digits.
const sampleUnique = "abcdefghij234";
const prefixParameter = template.parameters?.["prefix"] as
  { maxLength?: number; minLength?: number } | undefined;
const prefixes = [
  String(parameters["prefix"]?.value),
  "a".repeat(prefixParameter?.minLength ?? 0),
  "a".repeat(prefixParameter?.maxLength ?? 0),
];

describe("F-03 Key Vault", () => {
  const keyVault = module("keyVault");

  it("F-03 AC-033 the Key Vault uses role-based access, no access policies, soft delete and purge protection", () => {
    const vaults = keyVault.resources.filter(
      (each) => each.type === "Microsoft.KeyVault/vaults",
    );
    expect(vaults).toHaveLength(1);
    expect(vaults[0]?.properties).toMatchObject({
      enableRbacAuthorization: true,
      accessPolicies: [],
      enableSoftDelete: true,
      enablePurgeProtection: true,
    });
    expect(keyVault.resources.map((each) => each.type)).not.toContain(
      "Microsoft.KeyVault/vaults/accessPolicies",
    );
  });

  it("F-03 AC-033 the web and jobs identities have only the Key Vault Secrets User role, on the vault", () => {
    expect(keyVault.parameters["readerPrincipalIds"]?.value).toEqual([
      webPrincipal,
      jobsPrincipal,
    ]);
    const assignments = roleAssignments(keyVault);
    expect(assignments).toHaveLength(1);
    const [assignment] = assignments;
    if (!assignment) return;
    expect(assignment["copy"]).toMatchObject({
      count: "[length(parameters('readerPrincipalIds'))]",
    });
    expect(roleOf(keyVault, assignment)).toBe(secretsUserRole);
    expect(assignment["scope"]).toContain("Microsoft.KeyVault/vaults");
    expect(assignment.properties).toMatchObject({
      principalId: "[parameters('readerPrincipalIds')[copyIndex()]]",
      principalType: "ServicePrincipal",
    });
    expect(assignment.name).toBe(
      expectedName(
        assignment,
        "parameters('readerPrincipalIds')[copyIndex()]",
        "secretsUserRoleId",
      ),
    );
  });

  it("F-03 AC-033 no other role assignment in the template targets the vault", () => {
    expect(onScope("Microsoft.KeyVault/vaults")).toHaveLength(1);
  });

  it("F-03 AC-033 the vault name is valid for Azure for every allowed prefix", () => {
    const [vault] = keyVault.resources.filter(
      (each) => each.type === "Microsoft.KeyVault/vaults",
    );
    expect(vault?.name).toBe(
      "[take(format('{0}-kv-{1}-{2}', parameters('prefix'), parameters('env'), uniqueString(resourceGroup().id)), 24)]",
    );
    for (const prefix of prefixes) {
      const name = `${prefix}-kv-prod-${sampleUnique}`.slice(0, 24);
      expect(name.length, name).toBeGreaterThanOrEqual(3);
      expect(name, name).toMatch(vaultNameRule);
    }
  });

  it("F-03 AC-033 main.bicep exposes the vault name and URI", () => {
    const outputs = template["outputs"] as Record<string, unknown>;
    expect(outputs).toHaveProperty("vaultName");
    expect(outputs).toHaveProperty("vaultUri");
  });
});

describe("F-03 Container Registry", () => {
  const registry = module("registry");

  it("F-03 AC-016 the registry is Basic with the admin user off", () => {
    const registries = registry.resources.filter(
      (each) => each.type === "Microsoft.ContainerRegistry/registries",
    );
    expect(registries).toHaveLength(1);
    expect(registries[0]?.["sku"]).toEqual({ name: "Basic" });
    expect(registries[0]?.properties).toMatchObject({
      adminUserEnabled: false,
    });
  });

  it("F-03 AC-016 the web identity alone pulls images with AcrPull", () => {
    expect(registry.parameters["pullPrincipalId"]?.value).toBe(webPrincipal);
    const assignments = roleAssignments(registry);
    expect(assignments).toHaveLength(1);
    const [assignment] = assignments;
    if (!assignment) return;
    expect(assignment["copy"]).toBeUndefined();
    expect(roleOf(registry, assignment)).toBe(acrPullRole);
    expect(assignment["scope"]).toContain(
      "Microsoft.ContainerRegistry/registries",
    );
    expect(assignment.properties).toMatchObject({
      principalId: "[parameters('pullPrincipalId')]",
      principalType: "ServicePrincipal",
    });
    expect(assignment.name).toBe(
      expectedName(
        assignment,
        "parameters('pullPrincipalId')",
        "acrPullRoleId",
      ),
    );
  });

  it("F-03 AC-016 no other role assignment in the template targets the registry", () => {
    expect(onScope("Microsoft.ContainerRegistry/registries")).toHaveLength(1);
  });

  it("F-03 AC-016 the registry name is valid for Azure for every allowed prefix", () => {
    const [found] = registry.resources.filter(
      (each) => each.type === "Microsoft.ContainerRegistry/registries",
    );
    expect(found?.name).toBe(
      "[format('{0}acr{1}{2}', parameters('prefix'), parameters('env'), uniqueString(resourceGroup().id))]",
    );
    for (const prefix of prefixes) {
      expect(`${prefix}acrprod${sampleUnique}`).toMatch(registryNameRule);
    }
  });

  it("F-03 AC-016 main.bicep exposes the registry name and login server", () => {
    const outputs = template["outputs"] as Record<string, unknown>;
    expect(outputs).toHaveProperty("registryName");
    expect(outputs).toHaveProperty("registryLoginServer");
  });
});
