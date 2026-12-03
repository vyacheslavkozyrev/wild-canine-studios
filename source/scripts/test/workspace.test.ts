import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

interface PackageJson {
  name?: string;
  private?: boolean;
  workspaces?: string[];
  engines?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
}

function readJson<T>(file: string): T {
  return JSON.parse(readFileSync(file, "utf8")) as T;
}

const rootPackage = readJson<PackageJson>(join(root, "package.json"));
const workspaces = rootPackage.workspaces ?? [];

function packageOf(workspace: string): PackageJson {
  return readJson<PackageJson>(join(root, workspace, "package.json"));
}

// Every `@wcs/*` package the workspace names in any dependency field.
function workspaceDependencies(workspace: string): string[] {
  const pkg = packageOf(workspace);
  const names = [
    pkg.dependencies,
    pkg.devDependencies,
    pkg.peerDependencies,
    pkg.optionalDependencies,
  ].flatMap((deps) => Object.keys(deps ?? {}));
  return [...new Set(names.filter((name) => name.startsWith("@wcs/")))].sort();
}

// Every file tracked in the whole repository, as a path from the repository root.
function trackedFiles(): string[] {
  return execFileSync("git", ["ls-files", "--full-name", ":/"], {
    cwd: root,
    encoding: "utf8",
    timeout: 30_000,
  })
    .split("\n")
    .filter(Boolean);
}

function testFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, encoding: "utf8" }).filter(
    (file) => /\.test\.tsx?$/.test(file) && !file.includes("node_modules"),
  );
}

describe("workspaces", () => {
  it("F-01 AC-001 the root is private and declares exactly the four workspaces", () => {
    expect(rootPackage.private).toBe(true);
    expect([...workspaces].sort()).toEqual([
      "apps/jobs",
      "apps/web",
      "packages/core",
      "packages/server",
    ]);
  });

  it.each([
    ["apps/web", "@wcs/web"],
    ["apps/jobs", "@wcs/jobs"],
    ["packages/core", "@wcs/core"],
    ["packages/server", "@wcs/server"],
  ])("F-01 AC-001 %s is named %s", (workspace, name) => {
    expect(packageOf(workspace).name).toBe(name);
  });

  it("F-01 AC-002 the only lock file is source/package-lock.json", () => {
    const lockFiles = trackedFiles().filter((file) =>
      /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?)$/.test(
        file,
      ),
    );
    expect(lockFiles).toEqual(["source/package-lock.json"]);
    for (const workspace of workspaces) {
      expect(existsSync(join(root, workspace, "package-lock.json"))).toBe(
        false,
      );
    }
  });

  it("F-01 AC-002 no node_modules folder is committed", () => {
    const committed = trackedFiles().filter((file) =>
      file.split("/").includes("node_modules"),
    );
    expect(committed).toEqual([]);
  });

  it.each([
    ["packages/core", []],
    ["packages/server", ["@wcs/core"]],
    ["apps/web", ["@wcs/core", "@wcs/server"]],
    ["apps/jobs", ["@wcs/core", "@wcs/server"]],
  ])(
    "F-01 AC-003 %s depends on exactly the workspaces %j",
    (workspace, expected) => {
      expect(workspaceDependencies(workspace)).toEqual(expected);
    },
  );

  it("F-01 AC-004 the Node engine is 22 or newer and enforced", () => {
    expect(rootPackage.engines?.node).toBe(">=22");
    const npmrc = readFileSync(join(root, ".npmrc"), "utf8")
      .split("\n")
      .map((line) => line.trim());
    expect(npmrc).toContain("engine-strict=true");
    expect(readFileSync(join(root, ".nvmrc"), "utf8").trim()).toMatch(
      /^v?22(\.|$)/,
    );
  });
});

describe("tests in every workspace", () => {
  it.each(workspaces)(
    "F-01 AC-017 %s has a Vitest project with at least one test file",
    (workspace) => {
      expect(existsSync(join(root, workspace, "vitest.config.ts"))).toBe(true);
      expect(testFiles(join(root, workspace, "test")).length).toBeGreaterThan(
        0,
      );
    },
  );

  it("F-01 AC-017 no Vitest configuration lets a project pass without tests", () => {
    const configs = [
      join(root, "vitest.config.ts"),
      ...workspaces.map((workspace) =>
        join(root, workspace, "vitest.config.ts"),
      ),
    ];
    const manifests = [
      join(root, "package.json"),
      ...workspaces.map((workspace) => join(root, workspace, "package.json")),
    ];
    for (const file of [...configs, ...manifests]) {
      expect(readFileSync(file, "utf8")).not.toMatch(/passWithNoTests/);
    }
  });
});

describe("git-ignored local files", () => {
  it.each([
    "apps/jobs/local.settings.json",
    "apps/web/.next/server/page.js",
    "apps/jobs/dist/index.js",
    "packages/core/dist/index.js",
    "apps/web/next-env.d.ts",
    "apps/web/tsconfig.tsbuildinfo",
    "packages/server/tsconfig.build.tsbuildinfo",
  ])("F-01 AC-021 %s is ignored", (path) => {
    const result = spawnSync("git", ["check-ignore", "--no-index", path], {
      cwd: root,
      encoding: "utf8",
      timeout: 30_000,
    });
    expect(result.status).toBe(0);
  });
});
