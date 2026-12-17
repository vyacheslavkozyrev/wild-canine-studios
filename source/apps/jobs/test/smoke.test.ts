import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { beforeEach, describe, expect, it, vi } from "vitest";

const jobsDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const appCalls = vi.hoisted(() => [] as string[]);

vi.mock("@azure/functions", () => ({
  app: new Proxy(
    {},
    {
      get: (_target, name) =>
        new Proxy(() => undefined, {
          apply: () => {
            appCalls.push(String(name));
          },
          get: (_fn, member) => () => {
            appCalls.push(`${String(name)}.${String(member)}`);
          },
        }),
    },
  ),
}));

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

describe("@wcs/jobs", () => {
  beforeEach(() => {
    appCalls.length = 0;
    vi.resetModules();
  });

  it("F-01 AC-015 loads the jobs entry module", async () => {
    await expect(import("../src/index")).resolves.toBeTypeOf("object");
  });

  it("F-01 AC-020 the entry module sets up the app and registers the F-15 queue trigger, the F-16 timer, the F-17 and F-20 queue triggers and the F-21 timer only", async () => {
    await import("../src/index");
    expect(appCalls).toEqual([
      "setup",
      "storageQueue",
      "timer",
      "storageQueue",
      "storageQueue",
      "timer",
    ]);
  });

  it("F-01 AC-020 host.json is version 2.0 with the extension bundle", () => {
    const host = readJson<{
      version?: string;
      extensionBundle?: { id?: string; version?: string };
    }>(join(jobsDir, "host.json"));
    expect(host.version).toBe("2.0");
    expect(host.extensionBundle?.id).toBe(
      "Microsoft.Azure.Functions.ExtensionBundle",
    );
    expect(host.extensionBundle?.version).toBe("[4.*, 5.0.0)");
  });

  it("F-01 AC-020 package.json main is the compiled entry in dist/", () => {
    const pkg = readJson<{
      main?: string;
      dependencies?: Record<string, string>;
    }>(join(jobsDir, "package.json"));
    expect(pkg.main).toBe("dist/index.js");
    expect(pkg.dependencies).toHaveProperty("@azure/functions");

    const configPath = join(jobsDir, "tsconfig.build.json");
    const { config } = ts.readConfigFile(configPath, ts.sys.readFile) as {
      config: unknown;
    };
    const parsed = ts.parseJsonConfigFileContent(
      config,
      ts.sys,
      jobsDir,
      undefined,
      configPath,
    );
    expect(parsed.errors).toEqual([]);
    expect(parsed.options.noEmit).toBe(false);

    const outputs = ts.getOutputFileNames(
      parsed,
      join(jobsDir, "src", "index.ts"),
      false,
    );
    expect(outputs).toContain(join(jobsDir, "dist", "index.js"));
  });

  it("F-15 AC-024 every relative import and re-export in the jobs sources ends in .js, so the compiled entry loads under Node", () => {
    const srcDir = join(jobsDir, "src");
    const bad: string[] = [];
    for (const file of readdirSync(srcDir, {
      recursive: true,
      encoding: "utf8",
    })
      .filter((f) => f.endsWith(".ts"))
      .sort()) {
      const text = readFileSync(join(srcDir, file), "utf8");
      bad.push(
        ...relativeSpecifiersWithoutJs(text).map((s) => `${file}: ${s}`),
      );
    }
    expect(bad).toEqual([]);
  });

  it("F-15 AC-024 the import scan finds every relative form that lacks .js and accepts the ones that have it", () => {
    const text = [
      'import { a } from "./a";',
      'import b from "../b";',
      'import "./c";',
      'export * from "./d";',
      'export { e } from "./e";',
      "export {",
      "  f,",
      '} from "./f";',
      'const g = await import("./g");',
      'import type { H } from "./h";',
      'import { ok } from "./ok.js";',
      'import { pkg } from "@wcs/core";',
      'export * from "./fine.js";',
    ].join("\n");
    expect(relativeSpecifiersWithoutJs(text)).toEqual([
      "./a",
      "../b",
      "./c",
      "./d",
      "./e",
      "./f",
      "./g",
      "./h",
    ]);
  });
});

function relativeSpecifiersWithoutJs(text: string): string[] {
  return [...text.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*["'](\.[^"']*)["']/g)]
    .map((m) => m[1] ?? "")
    .filter((spec) => !spec.endsWith(".js"));
}
