import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const envExamplePath = "source/apps/web/.env.example";
const envExample = readFileSync(join(repo, envExamplePath), "utf8");

const signInVariables = [
  "ADMIN_EMAIL",
  "AUTH_SECRET",
  "AUTH_GOOGLE_ID",
  "AUTH_GOOGLE_SECRET",
  "AUTH_URL",
] as const;

// A sign-in variable given a value: `NAME=value` (env files, shell) or
// `NAME: value` (YAML, object literals), the name optionally quoted; not a
// shell expansion with a default (`${ADMIN_EMAIL:-}`).
const assignment = new RegExp(
  `(?<![A-Za-z0-9_]|\\$\\{)(${signInVariables.join("|")})["']?[ \\t]*[:=][ \\t]*([^\\s,;)}]*)`,
  "g",
);

// A reference to a value kept elsewhere, not a value: a GitHub Actions
// expression (`${{ secrets.ADMIN_EMAIL }}`) or a shell variable (`$X`, `${X:-}`).
const reference = /^["']?\$(\{\{|\{|[A-Za-z_])/;
// Code reads the value from a variable (`AUTH_URL: url`, `ADMIN_EMAIL: undefined`).
const codeFile = /\.(ts|tsx|js|mjs)$/;
// Test fixtures may hold made-up values that are clearly not real ones.
const testFile = /(^|\/)test\//;
const madeUp =
  /@example\.com$|-value$|for-tests-only|^https?:\/\/(localhost(:\d+)?|wildcaninestudios\.com)$/i;

interface Filled {
  readonly file: string;
  readonly name: string;
}

/** The sign-in variables a file's text gives a value. */
function filledIn(file: string, text: string): Filled[] {
  const found: Filled[] = [];
  for (const match of text.matchAll(assignment)) {
    const name = match[1] ?? "";
    const captured = match[2] ?? "";
    const raw = captured.replace(/^`+|`+$/g, "");
    // A string literal in code: quotes or a template literal.
    const quoted = /^["'`]/.test(captured);
    const value = raw.replace(/^["']|["']$/g, "");
    if (value === "" || reference.test(raw)) continue;
    if (codeFile.test(file) && !quoted) continue;
    if (testFile.test(file) && madeUp.test(value)) continue;
    found.push({ file, name });
  }
  return found;
}

function trackedTextFiles(): string[] {
  return execFileSync("git", ["ls-files", "--full-name", ":/"], {
    cwd: repo,
    encoding: "utf8",
    timeout: 30_000,
  })
    .split("\n")
    .filter(Boolean);
}

function readText(file: string): string | undefined {
  const path = join(repo, file);
  // A tracked file deleted in the working tree holds no value.
  if (!existsSync(path)) return undefined;
  const bytes = readFileSync(path);
  return bytes.includes(0) ? undefined : bytes.toString("utf8");
}

describe("F-08 AC-045 .env.example lists the sign-in variables, empty", () => {
  it.each(signInVariables)(
    "F-08 AC-045 lists %s with an empty value",
    (name) => {
      expect(envExample).toMatch(new RegExp(`^${name}=$`, "m"));
    },
  );

  it("F-08 AC-045 says where each value comes from and that values go only in .env.local", () => {
    const comments = envExample
      .split("\n")
      .filter((line) => line.startsWith("#"))
      .join("\n");
    for (const statement of [
      "Values go only in `.env.local`",
      "Google Cloud Console",
      "generated random secret",
      "client ID",
      "client secret",
      "http://localhost:3000",
      'infra/README.md, "Admin sign-in"',
      ...signInVariables,
    ]) {
      expect(comments, statement).toContain(statement);
    }
  });
});

describe("F-08 AC-045 no committed file holds a sign-in value", () => {
  it("F-08 AC-045 the repository's text files fill in no sign-in variable", () => {
    const files = trackedTextFiles();
    expect(files).toContain(envExamplePath);
    const filled = files.flatMap((file) => {
      const text = readText(file);
      return text === undefined ? [] : filledIn(file, text);
    });
    expect(filled).toEqual([]);
  });

  // The values below are assembled at run time so that this file holds none.
  const set = (name: string, value: string) => `${name}=${value}`;
  const yaml = (name: string, value: string) => `${name}: ${value}`;

  it.each([
    ["an env file", ".env.local", set("ADMIN_EMAIL", "someone@gmail.com")],
    ["a YAML file", "deploy.yml", yaml("AUTH_SECRET", "abc123")],
    ["a quoted name", "a.json", `"AUTH_GOOGLE_ID"${': "123.apps"'}`],
    ["a string in code", "auth.ts", yaml("AUTH_GOOGLE_SECRET", '"GOCSPX-x"')],
    ["a template string in code", "auth.ts", yaml("AUTH_SECRET", "`abc123`")],
    ["a real value in a test", "test/a.ts", yaml("ADMIN_EMAIL", '"a@b.co"')],
    [
      "a Markdown example",
      "README.md",
      "`" + set("AUTH_URL", "https://x") + "`",
    ],
  ])("F-08 AC-045 finds a value in %s", (_case, file, text) => {
    expect(filledIn(file, text)).toHaveLength(1);
  });

  it.each([
    ["an empty value", ".env.example", set("AUTH_URL", "")],
    ["an empty string", "a.ts", yaml("ADMIN_EMAIL", '""')],
    [
      "a secret reference",
      "deploy.yml",
      yaml("ADMIN_EMAIL", "${{ secrets.ADMIN_EMAIL }}"),
    ],
    ["a shell variable", "a.sh", set("ADMIN_EMAIL", "$ADMIN_EMAIL")],
    ["a shell default", "a.sh", 'adminEmail="${ADMIN_EMAIL:-}"'],
    ["a variable in code", "a.ts", yaml("AUTH_URL", "url")],
    [
      "a made-up test value",
      "test/a.ts",
      yaml("ADMIN_EMAIL", '"owner@example.com"'),
    ],
    ["a longer name", "a.env", set("X_AUTH_URL", "https://x")],
    ["a name in prose", "a.md", "`AUTH_URL` is the site's address"],
  ])("F-08 AC-045 accepts %s", (_case, file, text) => {
    expect(filledIn(file, text)).toEqual([]);
  });
});
