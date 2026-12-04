import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Compiles and lints the Bicep templates with the installed Bicep CLI (no network),
// once per change: the result is cached on disk under node_modules/.cache, keyed by
// the Bicep version, this helper and every file in infra/, so each test file reuses it.

const sourceDir = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
export const infraDir = resolve(sourceDir, "../infra");
const cacheDir = join(sourceDir, "node_modules/.cache/wcs-infra");

export interface ArmResource {
  type: string;
  name: string;
  location?: string;
  properties?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface ArmTemplate {
  parameters?: Record<string, { type: string; defaultValue?: unknown }>;
  resources: ArmResource[] | Record<string, ArmResource>;
  [key: string]: unknown;
}

export interface Compiled {
  template: ArmTemplate;
  lint: string[];
  parameters: Record<string, { value: unknown }>;
}

// Every file under infra/, relative to it, sorted.
export function infraFiles(dir = infraDir, prefix = ""): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) =>
      entry.isDirectory()
        ? infraFiles(join(dir, entry.name), `${prefix}${entry.name}/`)
        : [`${prefix}${entry.name}`],
    )
    .sort();
}

// Runs the Azure CLI offline (no version check, no telemetry) with a time limit.
function az(...args: string[]): string {
  const result = spawnSync("az", ["bicep", ...args], {
    cwd: infraDir,
    env: {
      ...process.env,
      AZURE_BICEP_CHECK_VERSION: "false",
      AZURE_CORE_COLLECT_TELEMETRY: "false",
    },
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    timeout: 120_000,
  });
  if (result.status !== 0) {
    const reason = result.error?.message ?? result.stderr;
    throw new Error(`az bicep ${args.join(" ")} failed:\n${reason}`);
  }
  return result.stdout;
}

function compileNow(): Compiled {
  const build = az("build", "--file", "main.bicep", "--stdout");
  // Lint exits 0 on warnings; SARIF lists them (level absent means warning).
  const sarif = JSON.parse(
    az("lint", "--file", "main.bicep", "--diagnostics-format", "sarif"),
  ) as { runs: { results: { ruleId: string; level?: string }[] }[] };
  const lint = sarif.runs
    .flatMap((run) => run.results)
    .filter((result) => result.level !== "note" && result.level !== "none")
    .map((result) => result.ruleId);
  const params = az("build-params", "--file", "main.bicepparam", "--stdout");
  const { parameters } = JSON.parse(
    (JSON.parse(params) as { parametersJson: string }).parametersJson,
  ) as Pick<Compiled, "parameters">;
  return { template: JSON.parse(build) as ArmTemplate, lint, parameters };
}

let memo: Compiled | undefined;

export function compile(): Compiled {
  if (memo) return memo;
  // Unlike build, `az bicep version` never downloads Bicep: a missing CLI fails here.
  const hash = createHash("sha256")
    .update(az("version"))
    .update(readFileSync(fileURLToPath(import.meta.url)));
  for (const file of infraFiles()) {
    hash.update(`${file}\0`).update(readFileSync(join(infraDir, file)));
  }
  const cacheFile = join(cacheDir, `${hash.digest("hex")}.json`);
  try {
    memo = JSON.parse(readFileSync(cacheFile, "utf8")) as Compiled;
  } catch {
    memo = compileNow();
    mkdirSync(cacheDir, { recursive: true });
    const temp = `${cacheFile}.${process.pid}.tmp`;
    writeFileSync(temp, JSON.stringify(memo));
    renameSync(temp, cacheFile);
  }
  return memo;
}

function list(template: ArmTemplate): ArmResource[] {
  return Array.isArray(template.resources)
    ? template.resources
    : Object.values(template.resources);
}

const deploymentType = "Microsoft.Resources/deployments";

// Every resource of the template and of its modules (nested deployments),
// the deployments themselves left out.
export function resources(template: ArmTemplate): ArmResource[] {
  return list(template).flatMap((resource) =>
    resource.type === deploymentType
      ? resources(resource.properties?.["template"] as ArmTemplate)
      : [resource],
  );
}

// The module deployments of the template, at every depth.
export function modules(template: ArmTemplate): ArmResource[] {
  return list(template)
    .filter((resource) => resource.type === deploymentType)
    .flatMap((resource) => [
      resource,
      ...modules(resource.properties?.["template"] as ArmTemplate),
    ]);
}

export function ofType(template: ArmTemplate, type: string): ArmResource[] {
  return resources(template).filter((resource) => resource.type === type);
}
