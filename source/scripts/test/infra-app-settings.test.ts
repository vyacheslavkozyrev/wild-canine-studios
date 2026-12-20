import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { infraDir } from "./infra/bicep";

const sourceDir = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

const skipped = new Set(["node_modules", "dist", ".next", "test"]);
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (skipped.has(name)) return [];
    const path = join(dir, name);
    return statSync(path).isDirectory()
      ? files(path)
      : /\.tsx?$/.test(name)
        ? [path]
        : [];
  });
}

// Names a file reads from the environment: `process.env.X`, `process.env["X"]`,
// `env["X"]`, and the quoted names handed to the files' own readers
// (`read(env, "X")`, `value("X")`) in files that touch the environment.
function envNames(roots: string[]): Set<string> {
  const names = new Set<string>();
  for (const root of roots) {
    for (const file of files(join(sourceDir, root))) {
      const text = readFileSync(file, "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/^\s*\/\/.*$/gm, "");
      if (!/process\.env|\benv\b/.test(text)) continue;
      for (const match of text.matchAll(
        /["'`]([A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+)["'`]|process\.env\.([A-Z][A-Z0-9_]+)/g,
      )) {
        const name = match[1] ?? match[2];
        if (name) names.add(name);
      }
    }
  }
  return names;
}

// Names the code mentions that the live apps do not need as a setting:
// local-only variables (connection strings, folders, the emulator key), values
// the code sets itself, and constants that are not environment variables.
const notSettings = new Set([
  "NODE_ENV",
  "NEXTAUTH_URL",
  "COSMOS_KEY",
  "COSMOS_AUTH",
  "PORTFOLIO_IMAGE_DIR",
  "AGREEMENTS_DIR",
  "PHOTOS_BLOB_CONNECTION",
  "PHOTOS_QUEUE_CONNECTION",
  "RELEASE_QUEUE_CONNECTION",
  "DELIVERY_QUEUE_CONNECTION",
  "MAX_BODY_BYTES",
  "AGREEMENT_LINK_MINUTES",
  "PREVIEW_LINK_MINUTES",
  "UPLOAD_LINK_MINUTES",
  "DOWNLOAD_LINK_MINUTES",
]);
// Queue names with a default in the code; the templates need not set them.
const defaulted = new Set(["PHOTOS_QUEUE_NAME", "DELIVERY_QUEUE_NAME"]);
// The trigger connections of the jobs are the setting prefixes `X__queueServiceUri`.
const triggerPrefixes = new Set([
  "RELEASE_QUEUE",
  "PHOTOS_QUEUE",
  "DELIVERY_QUEUE",
]);
// Read by the jobs app only.
const jobsOnly = new Set(["GALLERY_LIFECYCLE_SCHEDULE"]);

function settings(module: string): Set<string> {
  const text = readFileSync(join(infraDir, "modules", module), "utf8");
  return new Set(
    [...text.matchAll(/\{\s*name:\s*'([A-Za-z0-9_]+)'/g)].flatMap((m) =>
      m[1] ? [m[1]] : [],
    ),
  );
}

const web = settings("web.bicep");
const jobs = settings("jobs.bicep");

function absent(names: Set<string>, present: Set<string>): string[] {
  return [...names].filter(
    (name) =>
      !notSettings.has(name) &&
      !defaulted.has(name) &&
      !(triggerPrefixes.has(name)
        ? present.has(`${name}__queueServiceUri`)
        : present.has(name)),
  );
}

describe("F-32 AC-013 settings audit", () => {
  it("F-32 AC-013 every variable the web app and the server code read is a setting of web.bicep", () => {
    const names = envNames(["apps/web", "packages/server/src"]);
    for (const name of jobsOnly) names.delete(name);
    expect(names.size).toBeGreaterThan(10);
    expect(absent(names, web)).toEqual([]);
  });

  it("F-32 AC-013 every variable the jobs code reads is a setting of jobs.bicep", () => {
    const names = envNames(["apps/jobs/src"]);
    expect(names.size).toBeGreaterThan(5);
    expect(absent(names, jobs)).toEqual([]);
  });

  it("F-32 AC-013 the sender of email gets its connection in both apps", () => {
    expect(web.has("EMAIL_CONNECTION")).toBe(true);
    expect(jobs.has("EMAIL_CONNECTION")).toBe(true);
  });

  it("F-32 AC-013 the audit finds a variable that a template lacks", () => {
    expect(absent(new Set(["STRIPE_SECRET_KEY"]), new Set())).toEqual([
      "STRIPE_SECRET_KEY",
    ]);
    expect(absent(new Set(["STRIPE_SECRET_KEY"]), web)).toEqual([]);
  });
});
