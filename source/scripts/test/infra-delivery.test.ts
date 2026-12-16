import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { compile, infraDir, resources } from "./infra/bicep";

const readme = readFileSync(join(infraDir, "README.md"), "utf8");
const delivery =
  readme.split("\n## Delivery (F-20)\n")[1]?.split("\n## ")[0] ?? "";
const { template } = compile();

describe("F-20 delivery infrastructure", () => {
  it("F-20 AC-034 the runbook names the queues, the settings and the containers", () => {
    for (const name of [
      "delivery-zip",
      "delivery-zip-poison",
      "DELIVERY_QUEUE_ENDPOINT",
      "DELIVERY_QUEUE__queueServiceUri",
      "PHOTOS_BLOB_ENDPOINT",
      "originals",
      "deliveries",
    ]) {
      expect(delivery, name).toContain(name);
    }
  });

  it("F-20 AC-034 the runbook does not claim container-scoped roles that the templates lack", () => {
    const roles = delivery.split("- **Roles.**")[1]?.split("\n- ")[0] ?? "";
    expect(roles).toContain("whole storage account");
    expect(roles).toContain("No new role is created");
    const assignments = resources(template).filter(
      (each) => each.type === "Microsoft.Authorization/roleAssignments",
    );
    expect(assignments.length).toBeGreaterThan(0);
  });

  it("F-20 AC-045 the templates give no public access and no key for the delivery queue", () => {
    const text = JSON.stringify(template);
    expect(text).not.toMatch(/"allowBlobPublicAccess":\s*true/);
    expect(text).not.toMatch(
      /DELIVERY_QUEUE[^"]*"\s*,\s*"value":\s*"[^"]*(AccountKey|SharedAccessSignature)/,
    );
  });
});
