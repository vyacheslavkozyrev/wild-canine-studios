import { spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

const allScripts = {
  "build:packages": "tsc -b packages",
  typecheck: "tsc",
  lint: "eslint .",
  "format:check": "prettier --check .",
  test: "vitest run",
  build: "tsc -b",
};

// A stand-in for npm: it records the script it is asked to run and the folder it runs in,
// fails for the script named in STUB_FAIL, and prints Vitest-style totals for the test script.
const stubNpm = `#!/usr/bin/env bash
script="$2"
echo "$script $(pwd -P)" >> "$STUB_LOG"
echo "running $script"
if [[ "$script" == "test" ]]; then
  printf ' Test Files  \\033[32m8 passed\\033[39m (8)\\n      Tests  \\033[32m117 passed\\033[39m (117)\\n'
fi
if [[ "$script" == "\${STUB_FAIL:-}" ]]; then
  exit 3
fi
exit 0
`;

let workdir: string;
let sourceDir: string;
let binDir: string;
let stubLog: string;

function writePackage(scripts: Record<string, string>): void {
  writeFileSync(
    join(sourceDir, "package.json"),
    JSON.stringify({ name: "wcs", private: true, type: "module", scripts }),
  );
}

function runCheck(options: { cwd?: string; fail?: string } = {}) {
  const result = spawnSync(
    "bash",
    [join(sourceDir, "scripts", "task-check.sh")],
    {
      cwd: options.cwd ?? workdir,
      encoding: "utf8",
      timeout: 20_000,
      env: {
        ...process.env,
        PATH: `${binDir}${delimiter}${process.env.PATH ?? ""}`,
        STUB_LOG: stubLog,
        STUB_FAIL: options.fail ?? "",
      },
    },
  );
  const calls = existsSync(stubLog)
    ? readFileSync(stubLog, "utf8").trim().split("\n").filter(Boolean)
    : [];
  return {
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
    lastLine: result.stdout.trimEnd().split("\n").at(-1) ?? "",
    steps: calls.map((call) => call.split(" ")[0]),
    folders: calls.map((call) => call.slice(call.indexOf(" ") + 1)),
  };
}

// A copy of the script in a temporary source/ folder with a stub npm on PATH,
// so these tests never run the real checks (the real check runs these tests).
beforeEach(() => {
  workdir = realpathSync(mkdtempSync(join(tmpdir(), "wcs-task-check-")));
  sourceDir = join(workdir, "source");
  binDir = join(workdir, "bin");
  stubLog = join(workdir, "npm-calls.log");
  mkdirSync(join(sourceDir, "scripts"), { recursive: true });
  mkdirSync(join(sourceDir, "node_modules"));
  mkdirSync(binDir);
  copyFileSync(
    join(root, "scripts", "task-check.sh"),
    join(sourceDir, "scripts", "task-check.sh"),
  );
  writeFileSync(join(binDir, "npm"), stubNpm);
  chmodSync(join(binDir, "npm"), 0o755);
  writePackage(allScripts);
});

afterEach(() => {
  rmSync(workdir, { recursive: true, force: true });
});

describe("task-check.sh", () => {
  it("F-01 AC-022 runs type check, lint, format check, tests and build in order, with a heading each, and exits 0", () => {
    const result = runCheck();

    expect(result.status).toBe(0);
    expect(result.steps).toEqual([
      "build:packages",
      "typecheck",
      "lint",
      "format:check",
      "test",
      "build",
    ]);
    const headings = result.stdout
      .split("\n")
      .filter((line) => line.startsWith("==> "));
    expect(headings).toEqual([
      "==> packages",
      "==> typecheck",
      "==> lint",
      "==> format",
      "==> test",
      "==> build",
    ]);
  });

  it.each([
    ["build:packages", "packages", ["build:packages"]],
    ["typecheck", "typecheck", ["build:packages", "typecheck"]],
    ["lint", "lint", ["build:packages", "typecheck", "lint"]],
    [
      "format:check",
      "format",
      ["build:packages", "typecheck", "lint", "format:check"],
    ],
    [
      "test",
      "test",
      ["build:packages", "typecheck", "lint", "format:check", "test"],
    ],
    [
      "build",
      "build",
      ["build:packages", "typecheck", "lint", "format:check", "test", "build"],
    ],
  ])(
    "F-01 AC-023 stops, exits non-zero and names the step when %s fails",
    (script, step, ran) => {
      const result = runCheck({ fail: script });

      expect(result.status).not.toBe(0);
      expect(result.steps).toEqual(ran);
      expect(result.stderr).toContain(`FAIL — step ${step} failed`);
      expect(result.stdout).not.toContain("PASS");
    },
  );

  it.each([
    ["build:packages", "packages"],
    ["typecheck", "typecheck"],
    ["lint", "lint"],
    ["format:check", "format"],
    ["test", "test"],
    ["build", "build"],
  ])(
    "F-01 AC-024 fails and names the step when the npm script %s is missing",
    (script, step) => {
      writePackage(
        Object.fromEntries(
          Object.entries(allScripts).filter(([name]) => name !== script),
        ),
      );

      const result = runCheck();

      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain(
        `FAIL — step ${step} is not configured: npm script "${script}" is missing`,
      );
      expect(result.steps).toEqual([]);
    },
  );

  it("F-01 AC-024 treats an empty npm script as not configured", () => {
    writePackage({ ...allScripts, lint: "" });

    const result = runCheck();

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("step lint is not configured");
  });

  it("F-01 AC-024 fails without running a step when source/package.json cannot be read", () => {
    writeFileSync(join(sourceDir, "package.json"), "{ not json");

    const result = runCheck();

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain(
      "FAIL — source/package.json cannot be read",
    );
    expect(result.steps).toEqual([]);
  });

  it("F-01 AC-025 fails with the npm ci hint when source/node_modules is missing", () => {
    rmSync(join(sourceDir, "node_modules"), { recursive: true });

    const result = runCheck();

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("run `npm ci` in source/");
    expect(result.steps).toEqual([]);
  });

  it.each([
    ["the temporary root", () => workdir],
    ["source/", () => sourceDir],
    ["source/scripts/", () => join(sourceDir, "scripts")],
    ["an unrelated folder", () => binDir],
  ])("F-01 AC-026 gives the same result when run from %s", (_label, cwd) => {
    const result = runCheck({ cwd: cwd() });

    expect(result.status).toBe(0);
    expect(new Set(result.folders)).toEqual(new Set([sourceDir]));
    expect(result.lastLine).toBe("PASS — tests: 8 files, 117 passed");
  });

  it("F-01 AC-026 fails when the test totals cannot be read", () => {
    writeFileSync(
      join(binDir, "npm"),
      '#!/usr/bin/env bash\necho "$2 $(pwd -P)" >> "$STUB_LOG"\nexit 0\n',
    );

    const result = runCheck();

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("totals could not be read");
  });
});
