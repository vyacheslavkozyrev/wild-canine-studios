import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

const baseSettings = [
  "strict",
  "noUncheckedIndexedAccess",
  "noImplicitOverride",
  "noFallthroughCasesInSwitch",
  "forceConsistentCasingInFileNames",
  "isolatedModules",
] as const;

interface PackageJson {
  workspaces?: string[];
  scripts?: Record<string, string>;
}

function readJson<T>(file: string): T {
  return JSON.parse(readFileSync(file, "utf8")) as T;
}

function workspaceDirs(): string[] {
  const patterns =
    readJson<PackageJson>(join(root, "package.json")).workspaces ?? [];
  return patterns.flatMap((pattern) => {
    if (!pattern.endsWith("/*")) return [join(root, pattern)];
    const parent = join(root, pattern.slice(0, -2));
    return readdirSync(parent, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => join(parent, entry.name));
  });
}

function parseConfig(file: string): ts.ParsedCommandLine {
  const parsed = ts.getParsedCommandLineOfConfigFile(
    file,
    {},
    {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic: (diagnostic) => {
        throw new Error(
          ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"),
        );
      },
    },
  );
  if (!parsed) throw new Error(`cannot parse ${file}`);
  return parsed;
}

// Every file the configuration extends, as TypeScript resolves them.
function extendsChain(file: string): string[] {
  const { configFile } = parseConfig(file).options as {
    configFile?: ts.TsConfigSourceFile;
  };
  return (configFile?.extendedSourceFiles ?? []).map((path) => resolve(path));
}

// Type-checks the workspace as `tsc --noEmit` does, plus one in-memory source file.
function diagnosticsFor(workspace: string, source: string): string[] {
  const parsed = parseConfig(join(workspace, "tsconfig.json"));
  const virtualFile = join(workspace, "src", "__f01_type_check_probe__.ts");
  const host = ts.createCompilerHost(parsed.options);
  const isVirtual = (fileName: string) => resolve(fileName) === virtualFile;
  const { getSourceFile, fileExists, readFile } = host;
  host.getSourceFile = (fileName, languageVersion, ...rest) =>
    isVirtual(fileName)
      ? ts.createSourceFile(fileName, source, languageVersion)
      : getSourceFile.call(host, fileName, languageVersion, ...rest);
  host.fileExists = (fileName) =>
    isVirtual(fileName) || fileExists.call(host, fileName);
  host.readFile = (fileName) =>
    isVirtual(fileName) ? source : readFile.call(host, fileName);

  const program = ts.createProgram({
    rootNames: [...parsed.fileNames, virtualFile],
    options: parsed.options,
    host,
  });
  return ts
    .getPreEmitDiagnostics(program)
    .filter(
      (diagnostic) => diagnostic.file && isVirtual(diagnostic.file.fileName),
    )
    .map((diagnostic) =>
      ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"),
    );
}

const workspaces = workspaceDirs();
const coreDir = join(root, "packages", "core");

describe("TypeScript configuration", () => {
  it("F-01 AC-006 the base configuration sets every strict setting", () => {
    const base = readJson<{ compilerOptions: Record<string, unknown> }>(
      join(root, "tsconfig.base.json"),
    );
    for (const setting of baseSettings) {
      expect(base.compilerOptions[setting], setting).toBe(true);
    }
  });

  it("F-01 AC-006 finds the workspaces to check", () => {
    expect(workspaces).toContain(coreDir);
    expect(workspaces).toContain(join(root, "packages", "server"));
  });

  it("F-01 AC-007 the root type check step runs every workspace's type check", () => {
    const rootScript = readJson<PackageJson>(join(root, "package.json")).scripts
      ?.typecheck;
    expect(rootScript).toMatch(/^npm run typecheck --workspaces(\s|$)/);
    expect(rootScript).not.toContain("--if-present");
  });

  describe.each(workspaces.map((dir) => [dir.slice(root.length + 1), dir]))(
    "%s",
    (_, dir) => {
      const tsconfig = join(dir, "tsconfig.json");

      it("F-01 AC-006 extends the base configuration and switches none of its settings off", () => {
        expect(existsSync(tsconfig)).toBe(true);
        expect(extendsChain(tsconfig)).toContain(
          join(root, "tsconfig.base.json"),
        );
        const { options } = parseConfig(tsconfig);
        for (const setting of baseSettings) {
          expect(options[setting], setting).toBe(true);
        }
      });

      it("F-01 AC-007 has a type check script", () => {
        const pkg = readJson<PackageJson>(join(dir, "package.json"));
        expect(pkg.scripts?.typecheck).toBe("tsc --noEmit");
      });

      it("F-01 AC-007 reports a type error", () => {
        expect(diagnosticsFor(dir, "export const n: number = 1;\n")).toEqual(
          [],
        );
        expect(
          diagnosticsFor(dir, 'export const n: number = "one";\n'),
        ).not.toEqual([]);
      });
    },
  );

  describe("core has no DOM or Node.js types", () => {
    it.each(["process", "window", "document", "fetch", "Buffer"])(
      "F-01 AC-008 rejects %s",
      (name) => {
        const messages = diagnosticsFor(
          coreDir,
          `export const probe = typeof ${name};\n`,
        );
        expect(messages.some((message) => message.includes(`'${name}'`))).toBe(
          true,
        );
      },
    );

    it("F-01 AC-008 accepts plain ECMAScript globals", () => {
      expect(
        diagnosticsFor(coreDir, "export const probe = Math.max(1, 2);\n"),
      ).toEqual([]);
    });
  });
});
