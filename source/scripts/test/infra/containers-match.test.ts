import { describe, expect, it } from "vitest";
import { COSMOS_CONTAINERS } from "../../../packages/server/src/repositories/cosmos/sdk";
import { compile, modules, resources, type ArmTemplate } from "./bicep";

const { template } = compile();
const found = modules(template).find((each) => each.name === "cosmos");
if (!found) throw new Error("module cosmos not found");
const nested = found.properties?.["template"] as ArmTemplate & {
  variables?: Record<string, unknown>;
};
const variables = nested.variables ?? {};
const accountType = "Microsoft.DocumentDB/databaseAccounts";
const [account] = resources(nested).filter((each) => each.type === accountType);
const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id);

describe("F-33 containers in the template", () => {
  it("F-33 AC-007 no catalog container and no container has throughput of its own", () => {
    const declared = variables["containers"] as { id: string }[];
    expect(declared.map(({ id }) => id)).not.toContain("catalog");
    expect(declared).toHaveLength(7);
    const containers = resources(nested).filter(
      (each) => each.type === `${accountType}/sqlDatabases/containers`,
    );
    expect(containers).toHaveLength(1);
    expect(containers[0]?.properties).not.toHaveProperty("options");
  });

  it("F-33 AC-008 the template's container ids and partition keys equal COSMOS_CONTAINERS", () => {
    const declared = (
      variables["containers"] as { id: string; partitionKey: string }[]
    )
      .map(({ id, partitionKey }) => ({ id, partitionKey }))
      .sort(byId);
    const mapped = Object.values(COSMOS_CONTAINERS)
      .map(({ id, partitionKey }) => ({ id, partitionKey }))
      .sort(byId);
    expect(declared).toEqual(mapped);
  });

  it("F-33 AC-009 the throughput limit, keys-off setting and account-scoped data role are unchanged", () => {
    expect(variables["freeThroughput"]).toBe(1000);
    expect(account?.properties).toMatchObject({
      capacity: { totalThroughputLimit: "[variables('freeThroughput')]" },
      disableLocalAuth: true,
    });
    expect(variables["dataContributorRoleId"]).toBe(
      "00000000-0000-0000-0000-000000000002",
    );
    const assignments = resources(nested).filter(
      (each) => each.type === `${accountType}/sqlRoleAssignments`,
    );
    expect(assignments).toHaveLength(1);
    expect(assignments[0]?.properties?.["scope"]).toMatch(
      /^\[resourceId\('Microsoft\.DocumentDB\/databaseAccounts', /,
    );
  });
});
