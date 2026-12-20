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

/** The text of a `## ` section, up to the next `## ` heading. */
function section(heading: string): string {
  return readme.split(`\n## ${heading}\n`)[1]?.split("\n## ")[0] ?? "";
}

// base.test.ts already scans every file under infra/, this one included, for values
// that look like a secret. The runbook adds one rule: no subscription, tenant or client
// id pasted in (the commands read them from the CLI).
const guid =
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;

describe("F-03 infrastructure runbook", () => {
  it("F-03 AC-047 F-08 AC-047 F-09 AC-032 F-15 AC-024 F-16 has the sections in order, Email sending after Secrets, Signed release copies after Email sending, Stripe after Signed release copies, Admin sign-in after GitHub setup", () => {
    const sections = [...readme.matchAll(/^## (.+)$/gm)].map((m) => m[1]);
    expect(sections).toEqual([
      "Prerequisites",
      "First deployment",
      "DNS records",
      "Secrets",
      "Email sending",
      "Signed release copies",
      "Session photos (F-17)",
      "Delivery (F-20)",
      "Gallery lifecycle (F-21)",
      "Stripe",
      "GitHub setup",
      "Admin sign-in",
      "Deploy and promote",
      "Going live",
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

describe("F-08 infrastructure runbook: Admin sign-in", () => {
  const signIn = section("Admin sign-in");
  const repo = join(infraDir, "..");

  it("F-08 AC-047 creates the Google Cloud project and a Web application OAuth client", () => {
    for (const statement of [
      "Google Cloud project",
      "Google Cloud Console",
      "OAuth client ID",
      "**Web application**",
    ]) {
      expect(signIn, statement).toContain(statement);
    }
  });

  it("F-08 AC-047 sets the consent screen to External in Testing with the studio account as test user", () => {
    expect(signIn).toContain('**"External"**');
    expect(signIn).toContain('**"Testing"**');
    expect(signIn).toMatch(
      /studio's Google account as the only \*\*test user\*\*/,
    );
  });

  it("F-08 AC-047 lists the local, app-address and site redirect URIs", () => {
    for (const uri of [
      "`http://localhost:3000/api/auth/callback/google`",
      "`https://<fqdn>/api/auth/callback/google`",
      "`https://<domain>/api/auth/callback/google`",
    ]) {
      expect(signIn, uri).toContain(uri);
    }
  });

  it("F-08 AC-047 puts the client ID, client secret, a generated AUTH_SECRET and ADMIN_EMAIL in .env.local locally", () => {
    const local = signIn.split(/^5\. \*\*Locally,\*\*/m)[1]?.split(/^6\. /m)[0];
    expect(local).toBeDefined();
    for (const statement of [
      "`source/apps/web/.env.local`",
      "`ADMIN_EMAIL`",
      "`AUTH_SECRET`",
      "`AUTH_GOOGLE_ID` the client ID",
      "`AUTH_GOOGLE_SECRET` the client secret",
      "`AUTH_URL`",
    ]) {
      expect(local, statement).toContain(statement);
    }
    expect(signIn).toContain("`openssl rand -base64 32`");
  });

  it("F-08 AC-047 sends each value in Azure to its source: repository secret, main.bicepparam, Key Vault", () => {
    const azure = signIn
      .split(/^6\. \*\*In Azure,\*\*/m)[1]
      ?.split(/^7\. /m)[0];
    expect(azure).toBeDefined();
    for (const statement of [
      "`ADMIN_EMAIL`: the GitHub repository secret `ADMIN_EMAIL` ([GitHub setup](#github-setup) step 4)",
      "`AUTH_GOOGLE_ID`: `param authGoogleId` in `infra/main.bicepparam`",
      "`AUTH_SECRET`: the Key Vault secret `auth-secret`",
      "`AUTH_GOOGLE_SECRET`: the Key Vault secret `auth-google-secret`",
      "`AUTH_URL`: set by the template",
    ]) {
      expect(azure, statement).toContain(statement);
    }
    expect(section("GitHub setup")).toMatch(
      /^4\. Add the repository \*\*secret\*\* `ADMIN_EMAIL`/m,
    );
    expect(readFileSync(join(infraDir, "main.bicepparam"), "utf8")).toMatch(
      /^param authGoogleId = /m,
    );
  });

  it("F-08 AC-047 lists the sign-in secrets in the Secrets table for F-08", () => {
    const table = section("Secrets");
    for (const name of ["auth-secret", "auth-google-secret"]) {
      expect(table, name).toMatch(
        new RegExp(`^\\| \`${name}\` \\| \`web\`.*\\| F-08 `, "m"),
      );
    }
  });

  it.each([
    ["CLAUDE.md", "infra/README.md#admin-sign-in"],
    ["spec/documents/architecture.md", "../../infra/README.md#admin-sign-in"],
  ])("F-08 AC-047 %s links to the Admin sign-in heading", (file, link) => {
    expect(readFileSync(join(repo, file), "utf8")).toContain(
      `["Admin sign-in"](${link})`,
    );
  });
});
