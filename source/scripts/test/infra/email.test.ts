import { describe, expect, it } from "vitest";
import { compile, modules, ofType, resources, type ArmTemplate } from "./bicep";

const { template, parameters } = compile();

const found = modules(template).find((each) => each.name === "email");
if (!found) throw new Error("module email not found");
const moduleParameters = found.properties?.["parameters"] as Record<
  string,
  { value?: unknown }
>;
const nested = found.properties?.["template"] as ArmTemplate & {
  variables?: Record<string, unknown>;
};
const email = resources(nested);
const variables = nested.variables ?? {};

const serviceType = "Microsoft.Communication/emailServices";
const domainType = `${serviceType}/domains`;
const senderType = `${domainType}/senderUsernames`;
const communicationType = "Microsoft.Communication/communicationServices";
const one = (type: string) => email.filter((each) => each.type === type)[0];
const service = one(serviceType);
const domain = one(domainType);
const sender = one(senderType);
const communication = one(communicationType);

const unique = "uniqueString(resourceGroup().id)";
const serviceName = `format('{0}-email-{1}-{2}', parameters('prefix'), parameters('env'), ${unique})`;
const communicationName = `format('{0}-acs-{1}-{2}', parameters('prefix'), parameters('env'), ${unique})`;
const domainId = `resourceId('${domainType}', ${serviceName}, parameters('domain'))`;

// Communication Services and Email Communication Service names: 1–63 letters, digits
// and hyphens, starting and ending with a letter or digit.
const nameRule = /^[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;
// uniqueString() returns 13 lowercase letters and digits.
const sampleUnique = "abcdefghij234";
const prefixParameter = template.parameters?.["prefix"] as
  { maxLength?: number; minLength?: number } | undefined;
const prefixes = [
  String(parameters["prefix"]?.value),
  "a".repeat(prefixParameter?.minLength ?? 0),
  "a".repeat(prefixParameter?.maxLength ?? 0),
];

describe("F-03 email", () => {
  it("F-03 AC-032 the Email Communication Service keeps its data in the United States", () => {
    expect(ofType(template, serviceType)).toHaveLength(1);
    expect(variables["dataLocation"]).toBe("United States");
    expect(service?.location).toBe("global");
    expect(service?.properties).toEqual({
      dataLocation: "[variables('dataLocation')]",
    });
  });

  it("F-03 AC-032 the email domain is the site's domain, customer managed", () => {
    expect(ofType(template, domainType)).toHaveLength(1);
    expect(moduleParameters["domain"]?.value).toBe("[parameters('domain')]");
    expect(parameters["domain"]?.value).toBe("wildcaninestudios.com");
    expect(domain?.name).toBe(
      `[format('{0}/{1}', ${serviceName}, parameters('domain'))]`,
    );
    expect(domain?.location).toBe("global");
    expect(domain?.properties).toMatchObject({
      domainManagement: "CustomerManaged",
    });
  });

  it("F-03 AC-032 the domain has the sender info with the studio's display name", () => {
    expect(ofType(template, senderType)).toHaveLength(1);
    expect(sender?.name).toBe(
      `[format('{0}/{1}/{2}', ${serviceName}, parameters('domain'), 'info')]`,
    );
    expect(nested.parameters?.["senderDisplayName"]?.defaultValue).toBe(
      "Wild Canine Studios",
    );
    expect(sender?.properties).toEqual({
      username: "info",
      displayName: "[parameters('senderDisplayName')]",
    });
  });

  it("F-03 AC-032 Communication Services keeps its data in the United States", () => {
    expect(ofType(template, communicationType)).toHaveLength(1);
    expect(communication?.location).toBe("global");
    expect(communication?.properties).toMatchObject({
      dataLocation: "[variables('dataLocation')]",
    });
  });

  it("F-03 AC-032 the domain is linked only when linkEmailDomain is on, off by default", () => {
    expect(template.parameters?.["linkEmailDomain"]).toEqual({
      type: "bool",
      defaultValue: false,
      metadata: expect.any(Object),
    });
    // The parameter file moves it to true by the runbook once the records are verified.
    expect(moduleParameters["linkEmailDomain"]?.value).toBe(
      "[parameters('linkEmailDomain')]",
    );
    expect(nested.parameters?.["linkEmailDomain"]?.defaultValue).toBe(false);
    // Off: an empty list; on: exactly the email domain's id.
    expect(communication?.properties?.["linkedDomains"]).toBe(
      `[if(parameters('linkEmailDomain'), createArray(${domainId}), createArray())]`,
    );
  });

  it("F-03 AC-032 the names are valid for Azure for every allowed prefix", () => {
    expect(service?.name).toBe(`[${serviceName}]`);
    expect(communication?.name).toBe(`[${communicationName}]`);
    for (const prefix of prefixes) {
      for (const name of [
        `${prefix}-email-prod-${sampleUnique}`,
        `${prefix}-acs-prod-${sampleUnique}`,
      ]) {
        expect(name, name).toMatch(nameRule);
      }
    }
  });

  it.each([
    ["an underscore", "wcs_email"],
    ["a leading hyphen", "-wcs-email"],
    ["a trailing hyphen", "wcs-email-"],
    ["a dot", "wcs.email"],
    ["64 characters", "a".repeat(64)],
  ])("F-03 AC-032 the name rule rejects %s", (_label, name) => {
    expect(name).not.toMatch(nameRule);
  });

  it("F-03 AC-032 main.bicep exposes the service names and no longer echoes the domain", () => {
    const outputs = template["outputs"] as Record<string, { value?: unknown }>;
    const moduleOutput = (name: string) =>
      `[reference(resourceId('Microsoft.Resources/deployments', 'email'), '2025-04-01').outputs.${name}.value]`;
    expect(outputs["emailServiceName"]?.value).toBe(
      moduleOutput("emailServiceName"),
    );
    expect(outputs["communicationServiceName"]?.value).toBe(
      moduleOutput("communicationServiceName"),
    );
    expect(outputs).not.toHaveProperty("domain");
  });
});
