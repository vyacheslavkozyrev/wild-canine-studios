import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const prettierBin = join(
  root,
  "node_modules",
  "prettier",
  "bin",
  "prettier.cjs",
);

const unformatted = "const  answer={value:42}\n";
const formatted = "const answer = { value: 42 };\n";

let workdir: string;

// A temporary folder with the repository's Prettier settings, so no test writes into the repository.
beforeEach(() => {
  workdir = mkdtempSync(join(tmpdir(), "wcs-format-"));
  copyFileSync(
    join(root, ".prettierrc.json"),
    join(workdir, ".prettierrc.json"),
  );
  copyFileSync(join(root, ".prettierignore"), join(workdir, ".prettierignore"));
});

afterEach(() => {
  rmSync(workdir, { recursive: true, force: true });
});

function writeFile(path: string, content: string): void {
  const file = join(workdir, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

function formatCheck(): { status: number | null; output: string } {
  const result = spawnSync(process.execPath, [prettierBin, "--check", "."], {
    cwd: workdir,
    encoding: "utf8",
    timeout: 30_000,
  });
  return { status: result.status, output: result.stdout + result.stderr };
}

describe("format check", () => {
  it("F-01 AC-014 passes on formatted files", () => {
    writeFile("src/index.ts", formatted);
    expect(formatCheck().status).toBe(0);
  });

  it("F-01 AC-014 fails on a file that is not formatted and names it", () => {
    writeFile("src/index.ts", unformatted);
    const { status, output } = formatCheck();
    // Prettier exits 1 for unformatted files and 2 when it fails to run.
    expect(status).toBe(1);
    expect(output).toContain("src/index.ts");
  });

  it.each([
    "apps/web/.next/server/page.js",
    "apps/jobs/dist/index.js",
    "packages/core/coverage/report.js",
    "package-lock.json",
  ])("F-01 AC-014 ignores %s", (path) => {
    writeFile("src/index.ts", formatted);
    writeFile(
      path,
      path.endsWith(".json")
        ? '{"lockfileVersion":3,  "a":[1,2]}'
        : unformatted,
    );
    expect(formatCheck().status).toBe(0);
  });
});
