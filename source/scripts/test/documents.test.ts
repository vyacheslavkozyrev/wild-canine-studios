import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

function read(...path: string[]): string {
  return readFileSync(join(repo, ...path), "utf8");
}

const claude = read("CLAUDE.md");
const architecture = read("spec", "documents", "architecture.md");
const policies = read("spec", "documents", "policies.md");
const features = read("spec", "documents", "features.md");
const envExample = read("source", "apps", "web", ".env.example");
const runbook = read("infra", "README.md");

const oldContentDir = "source/apps/web/content";
const seedDir = "source/packages/server/seed/content";

/** The text of a `## ` section, up to the next `## ` heading. */
function section(text: string, heading: string): string {
  const start = text.indexOf(`\n## ${heading}\n`);
  if (start === -1) return "";
  const end = text.indexOf("\n## ", start + 1);
  return text.slice(start, end === -1 ? undefined : end);
}

/** The statements a text does not contain. */
function missingStatements(text: string, statements: readonly string[]) {
  return statements.filter((statement) => !text.includes(statement));
}

/** The emulator's start command, as `.env.example` gives it. */
function dockerRunLine(text: string): string {
  const match = /docker run [^\n]+/.exec(text);
  return match?.[0].trim() ?? "";
}

/** A filled key, a connection string's key or a base64 account key. */
function keyLeaks(text: string): string[] {
  return [/COSMOS_KEY=[^\s`]/, /AccountKey=/, /[A-Za-z0-9+/]{86}==/]
    .map((pattern) => pattern.exec(text)?.[0])
    .filter((match): match is string => match !== undefined);
}

const setupStatements = [
  dockerRunLine(envExample),
  "source/apps/web/.env.example",
  "source/apps/web/.env.local",
  "COSMOS_ENDPOINT=http://localhost:8081",
  "COSMOS_DATABASE=wcs",
  "COSMOS_KEY",
  "npm run seed -w @wcs/server",
  "npm run test:cosmos -w @wcs/server",
];

describe("F-07 AC-031 the documents follow the content into the database", () => {
  it("F-07 AC-031 .env.example gives the emulator's docker run line", () => {
    expect(dockerRunLine(envExample)).toMatch(
      /^docker run .*azure-cosmos-emulator:vnext/,
    );
  });

  it("F-07 AC-031 CLAUDE.md no longer names the web app's content folder", () => {
    expect(claude).not.toContain(oldContentDir);
    expect(claude).toContain(seedDir);
  });

  it("F-07 AC-031 CLAUDE.md Setup gives the emulator, .env.local and the seed command", () => {
    const setup = section(claude, "Setup");
    expect(setup).not.toBe("");
    expect(missingStatements(setup, setupStatements)).toEqual([]);
  });

  it.each([
    ["CLAUDE.md", claude],
    ["architecture.md", architecture],
    ["policies.md", policies],
    ["features.md", features],
    ["infra/README.md", runbook],
    [".env.example", envExample],
  ])(
    "F-07 AC-031 %s fills no key: the value goes only in .env.local",
    (_name, text) => {
      expect(keyLeaks(text)).toEqual([]);
    },
  );

  it("F-07 AC-031 .env.example leaves every variable empty", () => {
    const assignments = envExample
      .split("\n")
      .filter((line) => /^[A-Z_]+=/.test(line));
    expect(assignments.length).toBeGreaterThan(0);
    expect(assignments.filter((line) => !/^[A-Z_]+=$/.test(line))).toEqual([]);
  });

  it("F-07 AC-031 architecture.md §5 names the emulator, the in-memory tests and the SDK packages", () => {
    const row = architecture
      .split("\n")
      .find((line) => line.startsWith("| Database client |"));
    expect(row).toBeDefined();
    expect(
      missingStatements(row ?? "", [
        "Cosmos DB emulator",
        "in-memory repositories",
        "`@azure/cosmos`",
        "`@azure/identity`",
      ]),
    ).toEqual([]);
    expect(architecture).not.toContain("the emulator is not needed");
  });

  it("F-07 AC-031 architecture.md names the old content folder only in the replaced decision 29", () => {
    const lines = architecture
      .split("\n")
      .filter((line) => line.includes(oldContentDir));
    for (const line of lines) expect(line).toMatch(/^29\. /);
  });

  it("F-07 AC-031 policies.md points to the policy versions in the database", () => {
    expect(policies).toContain("The texts are policy versions in the database");
    expect(policies).toContain(`\`${seedDir}/en/policies/<id>.md\``);
    expect(policies).not.toContain(oldContentDir);
  });

  it("F-07 AC-031 features.md points to the seed data, not the web app's content folder", () => {
    expect(features).not.toContain(oldContentDir);
    const entry = features.slice(
      features.indexOf("### F-07"),
      features.indexOf("### F-08"),
    );
    expect(entry).toContain(`\`${seedDir}/{en,es}/\``);
  });
});

describe("F-07 AC-031 the document checks catch faults", () => {
  it("F-07 AC-031 names a Setup statement that is missing", () => {
    const setup = section(
      "# T\n\n## Setup\n\nnpm run seed -w @wcs/server\n\n## Next\n\ndocker run x\n",
      "Setup",
    );
    expect(missingStatements(setup, ["npm run seed -w @wcs/server"])).toEqual(
      [],
    );
    expect(missingStatements(setup, ["docker run x"])).toEqual([
      "docker run x",
    ]);
  });

  it("F-07 AC-031 finds no section when the heading is missing", () => {
    expect(section("# T\n\n## Other\n\ntext\n", "Setup")).toBe("");
  });

  it("F-07 AC-031 names a filled key, a connection string and an account key", () => {
    const accountKey = `${"A".repeat(86)}==`;
    expect(keyLeaks("COSMOS_KEY=secret")).toEqual(["COSMOS_KEY=s"]);
    expect(keyLeaks("Endpoint=x;AccountKey=y")).toEqual(["AccountKey="]);
    expect(keyLeaks(`key ${accountKey}`)).toEqual([accountKey]);
    expect(keyLeaks("`COSMOS_KEY=` blanks the key\nCOSMOS_KEY=\n")).toEqual([]);
  });

  it("F-07 AC-031 finds no docker run line in a text without one", () => {
    expect(dockerRunLine("COSMOS_KEY=\n")).toBe("");
  });
});
