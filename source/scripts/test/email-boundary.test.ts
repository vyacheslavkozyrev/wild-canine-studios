import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../..");
const sdk = "@azure/communication-email";
const senderFile = "packages/server/src/email/sender-acs.ts";

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return ["node_modules", ".next", "dist"].includes(entry.name)
        ? []
        : sourceFiles(path);
    }
    return /\.(ts|tsx|mjs|js)$/.test(entry.name) ? [path] : [];
  });
}

const importsSdk = (path: string): boolean =>
  new RegExp(
    `from\\s+["']${sdk}["']|import\\(\\s*["']${sdk}["']|require\\(\\s*["']${sdk}["']`,
  ).test(readFileSync(path, "utf8"));

describe("F-09 AC-020 email SDK boundary", () => {
  const importers = ["packages", "apps"]
    .flatMap((dir) => sourceFiles(join(root, dir)))
    .filter((path) => !relative(root, path).includes("/test/"))
    .filter(importsSdk)
    .map((path) => relative(root, path));

  it("F-09 AC-020 the Communication Services SDK is imported only in the sender's file in server", () => {
    expect(importers).toEqual([senderFile]);
  });

  it("F-09 AC-020 no web or core file imports the SDK", () => {
    expect(
      importers.filter((file) => /^(apps\/web|packages\/core)\//.test(file)),
    ).toEqual([]);
  });

  it("F-09 AC-020 only the server workspace declares the SDK", () => {
    for (const workspace of ["packages/core", "apps/web", "apps/jobs"]) {
      const manifest = readFileSync(
        join(root, workspace, "package.json"),
        "utf8",
      );
      expect(manifest).not.toContain(sdk);
    }
  });
});
