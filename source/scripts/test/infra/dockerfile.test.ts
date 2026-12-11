import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const dockerfile = readFileSync(join(root, "apps/web/Dockerfile"), "utf8");
const dockerignore = readFileSync(join(root, ".dockerignore"), "utf8");

interface Instruction {
  keyword: string;
  args: string;
}

// Joins continuation lines, drops comments and blank lines, and splits each
// instruction into its keyword and arguments.
function parse(text: string): Instruction[] {
  return text
    .split("\n")
    .filter((line) => !/^\s*#/.test(line))
    .join("\n")
    .replace(/\\\n/g, " ")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "")
    .map((line) => {
      const match = /^(\S+)\s*(.*)$/.exec(line);
      return {
        keyword: (match?.[1] ?? "").toUpperCase(),
        args: match?.[2] ?? "",
      };
    });
}

// Groups the instructions by build stage (each FROM opens one).
function stages(instructions: Instruction[]): Instruction[][] {
  const result: Instruction[][] = [];
  for (const instruction of instructions) {
    if (instruction.keyword === "FROM") result.push([]);
    result.at(-1)?.push(instruction);
  }
  return result;
}

const instructions = parse(dockerfile);
const allStages = stages(instructions);
const finalStage = allStages.at(-1) ?? [];
const buildStages = allStages.slice(0, -1);

function args(stage: Instruction[], keyword: string): string[] {
  return stage.filter((i) => i.keyword === keyword).map((i) => i.args);
}

// `ENV A=1 B=2` and the legacy `ENV A 1` form, as name → value.
function envOf(stage: Instruction[]): Map<string, string> {
  const env = new Map<string, string>();
  for (const line of args(stage, "ENV")) {
    if (!line.includes("=")) {
      const [name = "", ...rest] = line.split(/\s+/);
      env.set(name, rest.join(" "));
      continue;
    }
    for (const pair of line.split(/\s+/)) {
      const [name = "", ...value] = pair.split("=");
      env.set(name, value.join("="));
    }
  }
  return env;
}

function argAndEnvNames(): string[] {
  const names = allStages.flatMap((stage) => [...envOf(stage).keys()]);
  for (const line of args(instructions, "ARG")) {
    names.push(line.split("=")[0]?.trim() ?? "");
  }
  return names;
}

const ignorePatterns = dockerignore
  .split("\n")
  .map((line) => line.trim())
  .filter((line) => line !== "" && !line.startsWith("#"));

function ignores(name: string): boolean {
  return ignorePatterns.some(
    (pattern) => pattern.replace(/^\*\*\//, "") === name,
  );
}

describe("F-03 web container image (apps/web/Dockerfile)", () => {
  it("F-03 AC-004 is multi-stage on a Node.js 24 base pinned to a full version tag", () => {
    expect(allStages.length).toBeGreaterThanOrEqual(2);
    for (const from of args(instructions, "FROM")) {
      expect(from).toMatch(/^node:24\.\d+\.\d+(-[a-z0-9.-]+)?(\s+AS\s+\S+)?$/i);
    }
  });

  it("F-03 AC-004 installs with npm ci from the lock file and builds @wcs/web", () => {
    const build = buildStages.flat();
    const copies = args(build, "COPY").join("\n");
    const runs = args(build, "RUN");
    expect(copies).toMatch(/\bpackage-lock\.json\b/);
    const ci = runs.findIndex((run) => /\bnpm ci\b/.test(run));
    const webBuild = runs.findIndex((run) =>
      /\bnpm run build (-w|--workspace)[ =]@wcs\/web\b/.test(run),
    );
    expect(ci).toBeGreaterThanOrEqual(0);
    expect(webBuild).toBeGreaterThan(ci);
    // F-15 decision 42: `core` and `server` are compiled before the web build reads them.
    const run = runs[webBuild] ?? "";
    expect(run.indexOf("npm run build:packages")).toBeGreaterThanOrEqual(0);
    expect(run.indexOf("npm run build:packages")).toBeLessThan(
      run.indexOf("npm run build -w @wcs/web"),
    );
    expect(runs.some((run) => /\bnpm install\b/.test(run))).toBe(false);
  });

  it("F-03 AC-004 copies only the standalone output, .next/static and public into the final stage", () => {
    const copies = args(finalStage, "COPY").map((line) =>
      line.split(/\s+/).filter((part) => !part.startsWith("--")),
    );
    expect(
      args(finalStage, "COPY").every((line) => /--from=\S+/.test(line)),
    ).toBe(true);
    expect(args(finalStage, "ADD")).toEqual([]);
    expect(copies).toEqual([
      ["/app/apps/web/.next/standalone", "./"],
      ["/app/apps/web/.next/static", "./apps/web/.next/static"],
      ["/app/apps/web/public", "./apps/web/public"],
    ]);
    expect(args(finalStage, "RUN")).toEqual([]);
  });

  it("F-03 AC-005 runs as a non-root user on port 3000 on all interfaces and starts server.js with node", () => {
    const users = args(finalStage, "USER");
    expect(users.length).toBeGreaterThan(0);
    expect(users.at(-1)).not.toMatch(/^(root|0)(:|$)/);
    const env = envOf(finalStage);
    expect(env.get("PORT")).toBe("3000");
    expect(env.get("HOSTNAME")).toBe("0.0.0.0");
    expect(args(finalStage, "EXPOSE")).toEqual(["3000"]);
    expect(args(finalStage, "CMD")).toEqual(['["node", "apps/web/server.js"]']);
    expect(args(finalStage, "ENTRYPOINT")).toEqual([]);
  });

  it("F-07 AC-033 the runtime stage sets NODE_ENV to production, so content reads are cached", () => {
    expect(envOf(finalStage).get("NODE_ENV")).toBe("production");
  });

  it("F-03 AC-006 has no ARG or ENV whose name suggests a secret", () => {
    const names = argAndEnvNames();
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) {
      expect(name).not.toMatch(/KEY|SECRET|TOKEN|PASSWORD|CONNECTION/i);
    }
  });

  it.each(["node_modules", ".next", ".git", ".env*", "local.settings.json"])(
    "F-03 AC-006 .dockerignore keeps %s out of the build context",
    (name) => {
      expect(ignores(name)).toBe(true);
    },
  );
});
