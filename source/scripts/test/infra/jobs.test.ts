import { describe, expect, it } from "vitest";
import {
  compile,
  modules,
  resources,
  type ArmResource,
  type ArmTemplate,
} from "./bicep";

const { template } = compile();

// Built-in role definition ids: Storage Blob Data Owner, Storage Queue Data
// Contributor, Storage Table Data Contributor; Monitoring Metrics Publisher.
const blobOwnerRole = "b7e6dc6d-f1e8-4753-8033-0f276bb0955b";
const queueRole = "974c5e8b-45b9-4653-ba55-5f855dd0fb88";
const tableRole = "0a9a7e1f-b9d0-4cc4-a60d-0319b160aaa3";
const metricsPublisherRole = "3913510d-42f4-4e42-8a64-420c390055eb";

const found = modules(template).find((each) => each.name === "jobs");
if (!found) throw new Error("module jobs not found");
const passed = found.properties?.["parameters"] as Record<
  string,
  { value?: unknown }
>;
const nested = found.properties?.["template"] as ArmTemplate & {
  variables?: Record<string, unknown>;
};
const variables = nested.variables ?? {};
const jobs = resources(nested);
const only = (type: string): ArmResource => {
  const all = jobs.filter((each) => each.type === type);
  if (all.length !== 1 || !all[0]) throw new Error(`one ${type} expected`);
  return all[0];
};

const accountType = "Microsoft.Storage/storageAccounts";
const insightsType = "Microsoft.Insights/components";
const roleAssignmentType = "Microsoft.Authorization/roleAssignments";
const account = only(accountType);
const container = only(`${accountType}/blobServices/containers`);
const insights = only(insightsType);
const plan = only("Microsoft.Web/serverfarms");
const app = only("Microsoft.Web/sites");
const assignments = jobs.filter((each) => each.type === roleAssignmentType);

const site = app.properties as Record<string, unknown> & {
  siteConfig: { appSettings: { name: string; value: string }[] };
  functionAppConfig: { deployment: { storage: unknown } };
};
const settings = Object.fromEntries(
  site.siteConfig.appSettings.map((each) => [each.name, each.value]),
);

const identityId = "[parameters('identityId')]";
const identityOutput = (name: string) =>
  `[reference(resourceId('Microsoft.Resources/deployments', 'identities'), '2025-04-01').outputs.${name}.value]`;
const accountName =
  "take(format('{0}fn{1}{2}', parameters('prefix'), parameters('env'), uniqueString(resourceGroup().id)), 24)";
const accountId = `resourceId('${accountType}', ${accountName})`;
const insightsId = `resourceId('${insightsType}', format('{0}-appi-jobs-{1}', parameters('prefix'), parameters('env')))`;

const withRole = (variable: string) =>
  assignments.filter((each) =>
    String(each.properties?.["roleDefinitionId"]).includes(variable),
  );

describe("F-03 Functions app for jobs", () => {
  it("F-03 AC-020 a Flex Consumption FC1 plan runs the app on Node.js 24", () => {
    expect(plan).toMatchObject({
      kind: "functionapp",
      sku: { name: "FC1", tier: "FlexConsumption" },
      properties: { reserved: true },
    });
    expect(app["kind"]).toBe("functionapp,linux");
    expect(site.serverFarmId).toBe(
      "[resourceId('Microsoft.Web/serverfarms', format('{0}-plan-jobs-{1}', parameters('prefix'), parameters('env')))]",
    );
    expect(site.functionAppConfig).toMatchObject({
      runtime: { name: "node", version: "24" },
      scaleAndConcurrency: { maximumInstanceCount: 40, instanceMemoryMB: 2048 },
    });
  });

  it("F-03 AC-020 the app runs as the jobs identity, HTTPS only, TLS 1.2, FTPS off, Key Vault references by the identity", () => {
    expect(app["identity"]).toEqual({
      type: "UserAssigned",
      userAssignedIdentities: {
        "[format('{0}', parameters('identityId'))]": {},
      },
    });
    expect(passed["identityId"]?.value).toBe(identityOutput("jobsId"));
    expect(passed["principalId"]?.value).toBe(
      identityOutput("jobsPrincipalId"),
    );
    expect(passed["clientId"]?.value).toBe(identityOutput("jobsClientId"));
    expect(passed["vaultUri"]?.value).toContain("outputs.vaultUri.value");
    expect(site).toMatchObject({
      httpsOnly: true,
      keyVaultReferenceIdentity: identityId,
      siteConfig: { minTlsVersion: "1.2", ftpsState: "Disabled" },
    });
  });

  it("F-03 AC-020 AC-021 app settings: host storage and telemetry by identity, secrets as Key Vault references, no connection string", () => {
    expect(settings).toEqual({
      AzureWebJobsStorage__accountName: `[${accountName}]`,
      AzureWebJobsStorage__credential: "managedidentity",
      AzureWebJobsStorage__clientId: "[parameters('clientId')]",
      APPLICATIONINSIGHTS_CONNECTION_STRING: `[reference(${insightsId}, '2020-02-02').ConnectionString]`,
      APPLICATIONINSIGHTS_AUTHENTICATION_STRING:
        "[format('ClientId={0};Authorization=AAD', parameters('clientId'))]",
      STORAGE_ACCOUNT_NAME: "[parameters('photoAccountName')]",
      RELEASE_QUEUE__queueServiceUri: "[parameters('queueEndpoint')]",
      RELEASE_QUEUE__credential: "managedidentity",
      RELEASE_QUEUE__clientId: "[parameters('clientId')]",
      COSMOS_ENDPOINT: "[parameters('cosmosEndpoint')]",
      COSMOS_DATABASE: "[parameters('cosmosDatabase')]",
      AZURE_CLIENT_ID: "[parameters('clientId')]",
      AGREEMENTS_BLOB_ENDPOINT: "[parameters('blobEndpoint')]",
      PHOTOS_QUEUE__queueServiceUri: "[parameters('queueEndpoint')]",
      PHOTOS_QUEUE__credential: "managedidentity",
      PHOTOS_QUEUE__clientId: "[parameters('clientId')]",
      PHOTOS_BLOB_ENDPOINT: "[parameters('blobEndpoint')]",
      DELIVERY_QUEUE__queueServiceUri: "[parameters('queueEndpoint')]",
      DELIVERY_QUEUE__credential: "managedidentity",
      DELIVERY_QUEUE__clientId: "[parameters('clientId')]",
      GALLERY_LIFECYCLE_SCHEDULE: "[parameters('galleryLifecycleSchedule')]",
      SITE_URL: "[parameters('siteUrl')]",
      GALLERY_COOKIE_SECRET:
        "[format('@Microsoft.KeyVault(SecretUri={0}secrets/gallery-cookie-secret)', parameters('vaultUri'))]",
      EMAIL_CONNECTION:
        "[format('@Microsoft.KeyVault(SecretUri={0}secrets/email-connection)', parameters('vaultUri'))]",
    });
    expect(JSON.stringify(template)).not.toMatch(
      /"AzureWebJobsStorage"|AccountKey/i,
    );
    expect(JSON.stringify(nested)).not.toContain("listKeys");
  });

  it("F-16 AC-026 the expire-deposits timer needs Cosmos and email only: no Stripe setting, host storage by identity", () => {
    expect(Object.keys(settings)).toEqual(
      expect.arrayContaining([
        "COSMOS_ENDPOINT",
        "COSMOS_DATABASE",
        "EMAIL_CONNECTION",
        "AzureWebJobsStorage__accountName",
      ]),
    );
    expect(Object.keys(settings).join(" ")).not.toMatch(/STRIPE/i);
    expect(JSON.stringify(nested)).not.toMatch(/stripe/i);
    // The host roles on the host account already cover the timer's leases and state.
    expect(assignments).toHaveLength(2);
  });

  it("F-15 AC-024 the queue trigger and the delivery settings come from the storage and Cosmos modules, by identity", () => {
    const deployment = (name: string, output: string) =>
      `[reference(resourceId('Microsoft.Resources/deployments', '${name}'), '2025-04-01').outputs.${output}.value]`;
    expect(passed["queueEndpoint"]?.value).toBe(
      deployment("storage", "queueEndpoint"),
    );
    expect(passed["blobEndpoint"]?.value).toBe(
      deployment("storage", "blobEndpoint"),
    );
    expect(passed["cosmosEndpoint"]?.value).toBe(
      deployment("cosmos", "endpoint"),
    );
    expect(passed["cosmosDatabase"]?.value).toBe(
      deployment("cosmos", "databaseName"),
    );
    expect(JSON.stringify(settings)).not.toMatch(
      /RELEASE_QUEUE(__connectionString)?"?:\s*"?UseDevelopment|AccountKey/,
    );
  });

  it("F-03 AC-020 Application Insights logs to the shared workspace with local auth off; jobs publishes metrics", () => {
    expect(insights.properties).toEqual({
      Application_Type: "web",
      WorkspaceResourceId: "[parameters('workspaceId')]",
      DisableLocalAuth: true,
    });
    expect(passed["workspaceId"]?.value).toBe(
      "[reference(resourceId('Microsoft.Resources/deployments', 'monitoring'), '2025-04-01').outputs.workspaceId.value]",
    );
    expect(variables["metricsPublisherRoleId"]).toBe(metricsPublisherRole);
    expect(withRole("metricsPublisherRoleId")).toMatchObject([
      {
        scope: `[${insightsId}]`,
        name: `[guid(${insightsId}, parameters('principalId'), variables('metricsPublisherRoleId'))]`,
      },
    ]);
  });

  it("F-03 AC-021 the host account has shared key off; the deployment container is private and read by the identity", () => {
    expect(account.properties).toMatchObject({
      allowBlobPublicAccess: false,
      allowSharedKeyAccess: false,
      defaultToOAuthAuthentication: true,
      supportsHttpsTrafficOnly: true,
      minimumTlsVersion: "TLS1_2",
    });
    expect(variables["deploymentContainer"]).toBe("deployments");
    expect(container.properties).toEqual({ publicAccess: "None" });
    expect(site.functionAppConfig.deployment.storage).toEqual({
      type: "blobContainer",
      value: `[format('{0}{1}', reference(${accountId}, '2023-05-01').primaryEndpoints.blob, variables('deploymentContainer'))]`,
      authentication: {
        type: "UserAssignedIdentity",
        userAssignedIdentityResourceId: identityId,
      },
    });
  });

  it("F-03 AC-021 the jobs identity gets the three host roles on the host account only", () => {
    const roleIds = (variables["hostRoleIds"] as string[]).map(
      (each) => variables[/'(\w+)'/.exec(each)?.[1] ?? ""],
    );
    expect(roleIds).toEqual([blobOwnerRole, queueRole, tableRole]);
    expect(withRole("hostRoleIds")).toMatchObject([
      {
        copy: { count: "[length(variables('hostRoleIds'))]" },
        scope: `[${accountId}]`,
        name: `[guid(${accountId}, parameters('principalId'), variables('hostRoleIds')[copyIndex()])]`,
        properties: {
          principalId: "[parameters('principalId')]",
          principalType: "ServicePrincipal",
        },
      },
    ]);
    expect(assignments).toHaveLength(2);
    const waits = JSON.stringify(app["dependsOn"]);
    for (const each of ["hostRoles", "metricsPublisherRoleId", "containers'"])
      expect(waits).toContain(each);
  });

  it("F-03 AC-020 basic publishing credentials are off for SCM and FTP", () => {
    const policies = jobs.filter(
      (each) =>
        each.type === "Microsoft.Web/sites/basicPublishingCredentialsPolicies",
    );
    expect(
      policies.map((each) => [each.name, each.properties?.["allow"]]),
    ).toEqual([
      [
        "[format('{0}/{1}', format('{0}-jobs-{1}', parameters('prefix'), parameters('env')), 'scm')]",
        false,
      ],
      [
        "[format('{0}/{1}', format('{0}-jobs-{1}', parameters('prefix'), parameters('env')), 'ftp')]",
        false,
      ],
    ]);
  });

  it("F-03 AC-020 new resource names follow the prefix; main.bicep outputs them", () => {
    expect([insights, plan, app, account].map((each) => each.name)).toEqual([
      "[format('{0}-appi-jobs-{1}', parameters('prefix'), parameters('env'))]",
      "[format('{0}-plan-jobs-{1}', parameters('prefix'), parameters('env'))]",
      "[format('{0}-jobs-{1}', parameters('prefix'), parameters('env'))]",
      `[${accountName}]`,
    ]);
    const outputs = template["outputs"] as Record<string, { value?: unknown }>;
    const moduleOutput = (name: string) =>
      `[reference(resourceId('Microsoft.Resources/deployments', 'jobs'), '2025-04-01').outputs.${name}.value]`;
    expect(outputs["jobsAppName"]?.value).toBe(moduleOutput("appName"));
    expect(outputs["jobsHostStorageName"]?.value).toBe(
      moduleOutput("hostAccountName"),
    );
  });
});
