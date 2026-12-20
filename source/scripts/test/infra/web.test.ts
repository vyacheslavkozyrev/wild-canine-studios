import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  compile,
  infraDir,
  infraFiles,
  modules,
  ofType,
  type ArmTemplate,
} from "./bicep";

const { template, lint, parameters } = compile();

const found = modules(template).find((each) => each.name === "web");
if (!found) throw new Error("module web not found");
const passed = found.properties?.["parameters"] as Record<
  string,
  { value?: unknown }
>;
const nested = found.properties?.["template"] as ArmTemplate & {
  variables?: Record<string, unknown>;
  outputs?: Record<string, { value?: unknown }>;
};
const variables = nested.variables ?? {};

const environmentType = "Microsoft.App/managedEnvironments";
const certificateType = `${environmentType}/managedCertificates`;
const appType = "Microsoft.App/containerApps";
const environment = ofType(template, environmentType)[0];
const certificates = ofType(template, certificateType);
const app = ofType(template, appType)[0];

type Copies = { copy: { name: string; count: string; input: unknown }[] };
type Loose = Copies & Record<string, unknown>;
const { configuration, template: body } = app?.properties as {
  configuration: Loose & { ingress: Loose; registries: unknown };
  template: { containers: Loose[]; scale: unknown };
};
const container = body.containers[0];
const copy = (of: Copies | undefined, name: string) =>
  of?.copy.find((each) => each.name === name);
const secrets = copy(configuration, "secrets");
const domains = copy(configuration.ingress, "customDomains");

const env = (container?.["env"] ?? []) as Record<string, unknown>[];

// The settings and secrets of F-03 and F-07, which later features only append to.
const earlierEnv = [
  { name: "PORT", value: "[string(variables('port'))]" },
  { name: "HOSTNAME", value: "0.0.0.0" },
  { name: "COSMOS_ENDPOINT", value: "[parameters('cosmosEndpoint')]" },
  { name: "COSMOS_DATABASE", value: "[parameters('cosmosDatabase')]" },
  { name: "AZURE_CLIENT_ID", value: "[parameters('identityClientId')]" },
];
const earlierSecrets = [
  "stripe-secret-key",
  "stripe-webhook-secret",
  "email-connection",
  "auth-secret",
];

const identityId = "[parameters('identityId')]";
const workspaceId =
  "resourceId('Microsoft.OperationalInsights/workspaces', parameters('workspaceName'))";
const hosts =
  "if(equals(parameters('customDomains'), 'off'), createArray(), variables('hosts'))";

describe("F-03 web container app", () => {
  it("F-03 AC-013 the Consumption environment sends its logs to the workspace, key read in the template", () => {
    expect(ofType(template, environmentType)).toHaveLength(1);
    expect(environment?.properties).toEqual({
      appLogsConfiguration: {
        destination: "log-analytics",
        logAnalyticsConfiguration: {
          customerId: `[reference(${workspaceId}, '2023-09-01').customerId]`,
          sharedKey: `[listKeys(${workspaceId}, '2023-09-01').primarySharedKey]`,
        },
      },
    });
    expect(passed["workspaceName"]?.value).toBe(
      "[reference(resourceId('Microsoft.Resources/deployments', 'monitoring'), '2025-04-01').outputs.workspaceName.value]",
    );
    expect(JSON.stringify(nested.outputs)).not.toMatch(/listKeys|sharedKey/);
    expect(lint).toEqual([]);
  });

  it("F-03 AC-014 the app deploys only once an image is given, the environment always", () => {
    expect(template.parameters?.["webImage"]?.defaultValue).toBe("");
    expect(passed["webImage"]?.value).toBe("[parameters('webImage')]");
    expect(variables["deployed"]).toBe("[not(empty(parameters('webImage')))]");
    expect(app?.["condition"]).toBe("[variables('deployed')]");
    expect(environment).not.toHaveProperty("condition");
  });

  it("F-03 AC-014 one replica of 0.25 vCPU and 0.5 GiB, external ingress on port 3000, HTTPS only", () => {
    expect(ofType(template, appType)).toHaveLength(1);
    expect(variables["port"]).toBe(3000);
    expect(container).toMatchObject({
      name: "web",
      image: "[parameters('webImage')]",
      resources: { cpu: "[json('0.25')]", memory: "0.5Gi" },
    });
    expect(env.slice(0, earlierEnv.length)).toEqual(earlierEnv);
    expect(body.scale).toEqual({ minReplicas: 1, maxReplicas: 1 });
    expect(configuration.ingress).toMatchObject({
      external: true,
      targetPort: "[variables('port')]",
      allowInsecure: false,
      transport: "auto",
    });
  });

  it("F-03 AC-014 liveness and readiness probes call /api/health on port 3000", () => {
    const probes = copy(container, "probes");
    expect(probes?.count).toBe(
      "[length(createArray('Liveness', 'Readiness'))]",
    );
    expect(probes?.input).toEqual({
      type: "[createArray('Liveness', 'Readiness')[copyIndex('probes')]]",
      httpGet: { path: "/api/health", port: "[variables('port')]" },
    });
  });

  it("F-07 AC-029 the app reaches Cosmos DB with its own identity's client id, never a key", () => {
    const deployment = (name: string) =>
      `reference(resourceId('Microsoft.Resources/deployments', '${name}'), '2025-04-01')`;
    expect(passed["cosmosEndpoint"]?.value).toBe(
      `[${deployment("cosmos")}.outputs.endpoint.value]`,
    );
    expect(passed["cosmosDatabase"]?.value).toBe(
      `[${deployment("cosmos")}.outputs.databaseName.value]`,
    );
    expect(passed["identityClientId"]?.value).toBe(
      `[${deployment("identities")}.outputs.webClientId.value]`,
    );
    // No key, no operator sign-in and no way to read a key: the module never touches the account itself.
    expect(JSON.stringify(nested)).not.toContain("COSMOS_KEY");
    expect(JSON.stringify(nested)).not.toContain("COSMOS_AUTH");
    expect(JSON.stringify(nested)).not.toContain("Microsoft.DocumentDB");
  });

  it("F-03 AC-015 multiple revisions, at most five inactive kept, traffic on the live revision", () => {
    expect(configuration.activeRevisionsMode).toBe("Multiple");
    expect(configuration.maxInactiveRevisions).toBe(5);
    // A redeployment keeps the traffic on the live revision, else on the latest.
    expect(template.parameters?.["liveRevision"]?.defaultValue).toBe("");
    expect(passed["liveRevision"]?.value).toBe("[parameters('liveRevision')]");
    expect(configuration.ingress["traffic"]).toBe(
      "[if(empty(parameters('liveRevision')), createArray(createObject('latestRevision', true(), 'weight', 100)), createArray(createObject('revisionName', parameters('liveRevision'), 'weight', 100)))]",
    );
  });

  it("F-03 AC-016 the app runs as the web identity and pulls from the registry with it, no password", () => {
    expect(app?.["identity"]).toEqual({
      type: "UserAssigned",
      userAssignedIdentities: {
        "[format('{0}', parameters('identityId'))]": {},
      },
    });
    expect(passed["identityId"]?.value).toContain("outputs.webId.value");
    expect(configuration.registries).toEqual([
      { server: "[parameters('registryLoginServer')]", identity: identityId },
    ]);
  });

  it("F-03 AC-016 AC-034 every secret is a Key Vault reference read by the web identity, none has a value", () => {
    expect(secrets?.count).toBe("[length(variables('secretNames'))]");
    expect(secrets?.input).toEqual({
      name: "[variables('secretNames')[copyIndex('secrets')]]",
      keyVaultUrl:
        "[format('{0}secrets/{1}', parameters('vaultUri'), variables('secretNames')[copyIndex('secrets')])]",
      identity: identityId,
    });
    expect(configuration).not.toHaveProperty("secrets");
    expect(
      (variables["secretNames"] as string[]).slice(0, earlierSecrets.length),
    ).toEqual(earlierSecrets);
  });

  it("F-03 AC-017 the apex and www host names, the domain given as a parameter", () => {
    expect(passed["domain"]?.value).toBe("[parameters('domain')]");
    expect(variables["hosts"]).toEqual([
      { name: "[parameters('domain')]", validation: "HTTP", cert: "apex" },
      {
        name: "[format('www.{0}', parameters('domain'))]",
        validation: "CNAME",
        cert: "www",
      },
    ]);
  });

  it("F-03 AC-017 custom domains are off by default, added without certificates, or bound with managed certificates", () => {
    expect(template.parameters?.["customDomains"]).toMatchObject({
      type: "string",
      defaultValue: "off",
      allowedValues: ["off", "added", "bound"],
    });
    expect(passed["customDomains"]?.value).toBe(
      "[parameters('customDomains')]",
    );
    // off: no host name; added and bound: both host names.
    expect(domains?.count).toBe(`[length(${hosts})]`);
    const name = `${hosts}[copyIndex('customDomains')].name`;
    const certificateId = `resourceId('${certificateType}', format('{0}-env-{1}', parameters('prefix'), parameters('env')), format('{0}-cert-{1}-{2}', parameters('prefix'), variables('hosts')[copyIndex('customDomains')].cert, parameters('env')))`;
    expect(domains?.input).toBe(
      `[if(equals(parameters('customDomains'), 'bound'), createObject('name', ${name}, 'bindingType', 'SniEnabled', 'certificateId', ${certificateId}), createObject('name', ${name}, 'bindingType', 'Disabled'))]`,
    );
  });

  it("F-03 AC-017 managed certificates exist only when bound and the app deploys, one per host name", () => {
    expect(certificates).toHaveLength(1);
    const certificate = certificates[0];
    expect(certificate?.["condition"]).toBe(
      "[and(variables('deployed'), equals(parameters('customDomains'), 'bound'))]",
    );
    expect(certificate?.["copy"]).toEqual({
      name: "certificates",
      count: "[length(variables('hosts'))]",
    });
    expect(certificate?.properties).toEqual({
      subjectName: "[variables('hosts')[copyIndex()].name]",
      domainControlValidation: "[variables('hosts')[copyIndex()].validation]",
    });
  });

  it("F-03 AC-017 main.bicep outputs what the runbook and workflows need", () => {
    const outputs = template["outputs"] as Record<string, { value?: unknown }>;
    const moduleOutput = (name: string) =>
      `[reference(resourceId('Microsoft.Resources/deployments', 'web'), '2025-04-01').outputs.${name}.value]`;
    const names = {
      webAppName: "appName",
      webEnvironmentName: "environmentName",
      webFqdn: "fqdn",
      webStaticIp: "staticIp",
      webVerificationId: "verificationId",
    };
    for (const [output, name] of Object.entries(names)) {
      expect(outputs[output]?.value, output).toBe(moduleOutput(name));
    }
    // The app outputs are empty while the app is skipped; the static IP is not.
    const ofApp = (path: string) =>
      `[coalesce(tryGet(if(variables('deployed'), reference(resourceId('${appType}', format('{0}-web-{1}', parameters('prefix'), parameters('env'))), '2024-03-01', 'full'), null()), 'properties', ${path}), '')]`;
    expect(nested.outputs).toMatchObject({
      appName: {
        value:
          "[if(variables('deployed'), format('{0}-web-{1}', parameters('prefix'), parameters('env')), '')]",
      },
      fqdn: { value: ofApp("'configuration', 'ingress', 'fqdn'") },
      verificationId: { value: ofApp("'customDomainVerificationId'") },
      staticIp: {
        value: `[reference(resourceId('${environmentType}', format('{0}-env-{1}', parameters('prefix'), parameters('env'))), '2024-03-01').staticIp]`,
      },
    });
  });
});

// The address the Google sign-in comes back to: the apex once bound, the app's own before.
const appAddress =
  "format('https://{0}-web-{1}.{2}', parameters('prefix'), parameters('env'), reference(resourceId('Microsoft.App/managedEnvironments', format('{0}-env-{1}', parameters('prefix'), parameters('env'))), '2024-03-01').defaultDomain)";
const siteUrl = `[if(equals(parameters('customDomains'), 'bound'), format('https://{0}', parameters('domain')), ${appAddress})]`;

describe("F-08 admin sign-in settings", () => {
  it("F-08 AC-046 ADMIN_EMAIL and AUTH_GOOGLE_ID are plain settings from parameters, empty by default", () => {
    for (const [name, parameter] of [
      ["ADMIN_EMAIL", "adminEmail"],
      ["AUTH_GOOGLE_ID", "authGoogleId"],
    ] as const) {
      expect(env, name).toContainEqual({
        name,
        value: `[parameters('${parameter}')]`,
      });
      expect(template.parameters?.[parameter], parameter).toMatchObject({
        type: "string",
        defaultValue: "",
      });
      expect(passed[parameter]?.value, parameter).toBe(
        `[parameters('${parameter}')]`,
      );
    }
    // The parameter file holds the Google client id once the owner sets it (a public
    // identifier); its shape is checked in base.test.ts.
  });

  it("F-08 AC-046 the admin account is never in the committed parameter file", () => {
    // deploy-web.sh passes it from the ADMIN_EMAIL repository secret (deploy-workflow.test.ts).
    expect(parameters).not.toHaveProperty("adminEmail");
  });

  it("F-08 AC-046 AUTH_SECRET and AUTH_GOOGLE_SECRET are Key Vault references with no value", () => {
    expect(variables["secretNames"]).toEqual([
      ...earlierSecrets,
      "auth-google-secret",
      "gallery-cookie-secret",
    ]);
    // Each secret setting names a declared secret, which is a Key Vault reference (F-03 AC-034).
    for (const [name, secretRef] of [
      ["AUTH_SECRET", "auth-secret"],
      ["AUTH_GOOGLE_SECRET", "auth-google-secret"],
    ] as const) {
      expect(env.find((each) => each["name"] === name)).toEqual({
        name,
        secretRef,
      });
    }
    expect(secrets?.input).not.toHaveProperty("value");
  });

  it("F-08 AC-046 AUTH_URL is the apex once its certificate is bound, the app's own address before", () => {
    // A variable that reads the environment's domain is inlined where it is used.
    expect(env).toContainEqual({ name: "AUTH_URL", value: siteUrl });
  });

  it("F-08 AC-046 the earlier settings are unchanged and the sign-in ones follow them", () => {
    expect(env).toEqual([
      ...earlierEnv,
      { name: "ADMIN_EMAIL", value: "[parameters('adminEmail')]" },
      { name: "AUTH_GOOGLE_ID", value: "[parameters('authGoogleId')]" },
      { name: "AUTH_SECRET", secretRef: "auth-secret" },
      { name: "AUTH_GOOGLE_SECRET", secretRef: "auth-google-secret" },
      { name: "AUTH_URL", value: siteUrl },
      {
        name: "PORTFOLIO_BLOB_ENDPOINT",
        value: "[parameters('portfolioBlobEndpoint')]",
      },
      {
        name: "RELEASE_QUEUE_ENDPOINT",
        value: "[parameters('releaseQueueEndpoint')]",
      },
      { name: "RELEASE_QUEUE_NAME", value: "release-copies" },
      {
        name: "AGREEMENTS_BLOB_ENDPOINT",
        value: "[parameters('portfolioBlobEndpoint')]",
      },
      {
        name: "PHOTOS_BLOB_ENDPOINT",
        value: "[parameters('portfolioBlobEndpoint')]",
      },
      {
        name: "PHOTOS_QUEUE_ENDPOINT",
        value: "[parameters('releaseQueueEndpoint')]",
      },
      {
        name: "DELIVERY_QUEUE_ENDPOINT",
        value: "[parameters('releaseQueueEndpoint')]",
      },
      { name: "STRIPE_SECRET_KEY", secretRef: "stripe-secret-key" },
      { name: "STRIPE_WEBHOOK_SECRET", secretRef: "stripe-webhook-secret" },
      { name: "SITE_URL", value: siteUrl },
      { name: "GALLERY_COOKIE_SECRET", secretRef: "gallery-cookie-secret" },
      { name: "EMAIL_CONNECTION", secretRef: "email-connection" },
    ]);
  });

  it("F-15 AC-024 the app gets the storage account's queue endpoint and the agreements blob endpoint, no key or connection string", () => {
    expect(passed["releaseQueueEndpoint"]?.value).toBe(
      "[reference(resourceId('Microsoft.Resources/deployments', 'storage'), '2025-04-01').outputs.queueEndpoint.value]",
    );
    expect(JSON.stringify(env)).not.toMatch(/RELEASE_QUEUE_CONNECTION/);
  });

  it("F-10 AC-037 the app gets the storage account's blob endpoint, no key or connection string", () => {
    expect(passed["portfolioBlobEndpoint"]?.value).toBe(
      "[reference(resourceId('Microsoft.Resources/deployments', 'storage'), '2025-04-01').outputs.blobEndpoint.value]",
    );
    expect(JSON.stringify(nested)).not.toContain("AccountKey");
    expect(JSON.stringify(nested)).not.toContain(
      "listKeys(resourceId('Microsoft.Storage",
    );
  });
});

describe("F-18 gallery settings", () => {
  it("F-18 AC-042 GALLERY_COOKIE_SECRET is a Key Vault reference with no literal value", () => {
    expect(variables["secretNames"]).toContain("gallery-cookie-secret");
    expect(
      env.find((each) => each["name"] === "GALLERY_COOKIE_SECRET"),
    ).toEqual({
      name: "GALLERY_COOKIE_SECRET",
      secretRef: "gallery-cookie-secret",
    });
    expect(secrets?.input).not.toHaveProperty("value");
  });
});

describe("F-16 Stripe settings", () => {
  it("F-16 AC-037 the web app has STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET and SITE_URL", () => {
    const names = env.map((each) => each["name"]);
    for (const name of [
      "STRIPE_SECRET_KEY",
      "STRIPE_WEBHOOK_SECRET",
      "SITE_URL",
    ])
      expect(names, name).toContain(name);
    expect(env).toContainEqual({ name: "SITE_URL", value: siteUrl });
  });

  it("F-16 AC-037 both Stripe secrets are Key Vault references with no literal value", () => {
    const secretNames = variables["secretNames"] as string[];
    for (const [name, secretRef] of [
      ["STRIPE_SECRET_KEY", "stripe-secret-key"],
      ["STRIPE_WEBHOOK_SECRET", "stripe-webhook-secret"],
    ] as const) {
      expect(secretNames).toContain(secretRef);
      expect(env.find((each) => each["name"] === name)).toEqual({
        name,
        secretRef,
      });
    }
    expect(secrets?.input).not.toHaveProperty("value");
    expect(configuration).not.toHaveProperty("secrets");
  });

  it("F-16 AC-037 no Stripe key or webhook secret value is in any template or parameter file", () => {
    const value = /\b(?:sk|rk|pk)_(?:test|live)_\w+|\bwhsec_\w+/;
    for (const file of infraFiles()) {
      if (!/\.(bicep|bicepparam)$/.test(file)) continue;
      expect(readFileSync(join(infraDir, file), "utf8"), file).not.toMatch(
        value,
      );
    }
    expect(JSON.stringify(template)).not.toMatch(value);
    expect(JSON.stringify(parameters)).not.toMatch(value);
  });
});
