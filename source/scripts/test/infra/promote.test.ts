import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parse } from "yaml";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const workflowText = readFileSync(
  join(repo, ".github", "workflows", "promote.yml"),
  "utf8",
);
const promoteScript = join(repo, "infra", "scripts", "promote.sh");

type Strings = Record<string, string>;
type Step = Partial<Record<"uses" | "run", string>> & {
  with?: Strings;
  env?: Strings;
};
type Job = { permissions?: Strings; steps: Step[] };
type Workflow = Record<"on" | "permissions" | "concurrency", unknown> & {
  jobs: Record<string, Job>;
};

const workflow = parse(workflowText) as Workflow;
const promote = workflow.jobs["promote"] ?? { steps: [] };

describe("F-03 promote workflow", () => {
  it("F-03 AC-042 is started by hand only", () => {
    expect(workflow.on).toEqual({ workflow_dispatch: null });
  });

  it("F-03 AC-042 signs in with OIDC from repository variables and runs promote.sh", () => {
    const login = promote.steps.find((s) => s.uses?.startsWith("azure/"));
    expect(login?.with).toEqual({
      "client-id": "${{ vars.AZURE_CLIENT_ID }}",
      "tenant-id": "${{ vars.AZURE_TENANT_ID }}",
      "subscription-id": "${{ vars.AZURE_SUBSCRIPTION_ID }}",
    });
    const script = promote.steps.find((s) => s.run?.includes("promote.sh"));
    expect(script?.run).toBe('infra/scripts/promote.sh "$RESOURCE_GROUP"');
    expect(script?.env).toEqual({
      RESOURCE_GROUP: "${{ vars.AZURE_RESOURCE_GROUP }}",
    });
  });

  it("F-03 AC-039 has least permissions and shares the deploy concurrency group without cancelling", () => {
    expect(workflow.permissions).toEqual({});
    expect(Object.keys(workflow.jobs)).toEqual(["promote"]);
    expect(promote.permissions).toEqual({
      contents: "read",
      "id-token": "write",
    });
    expect(workflow.concurrency).toEqual({
      group: "deploy-production",
      "cancel-in-progress": false,
    });
  });

  it("F-03 AC-039 pins every action to a full commit SHA", () => {
    const uses = promote.steps.flatMap((step) =>
      step.uses ? [step.uses] : [],
    );
    expect(uses.length).toBe(2);
    for (const action of uses) {
      expect(action).toMatch(/^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/);
    }
  });

  it("F-03 AC-040 holds no secret value and prints none", () => {
    // Built from parts so this file is not itself flagged by a secret scanner.
    const secretLike = [
      new RegExp(["sk", "rk", "pk"].map((p) => `${p}_(live|test)_`).join("|")),
      new RegExp("wh" + "sec_"),
      /AccountKey=|SharedAccessSignature=|-----BEGIN [A-Z ]*PRIVATE KEY/,
      /(password|secret|token)\s*[:=]\s*['"][^'"]+['"]/i,
    ];
    for (const pattern of secretLike) expect(workflowText).not.toMatch(pattern);
    const unpinned = workflowText.replace(/@[0-9a-f]{40}\b/g, "@");
    expect(unpinned).not.toMatch(/[A-Za-z0-9+/]{40,}/);
    expect(workflowText).not.toMatch(/client-secret|creds:|secrets\./);
  });
});

// A stand-in for az: records every call, answers from the STUB_* variables.
const stubAz = `#!/usr/bin/env bash
printf '%s\\n' "$*" >> "$STUB_LOG"
case "$1 $2 $3" in
  "containerapp list "*) echo "\${STUB_APP:-}" ;;
  "containerapp ingress traffic")
    [[ "$4" == show ]] && echo "\${STUB_STAGING:-}" ;;
  "containerapp revision list") printf '%s\\n' $STUB_ACTIVE ;;
esac
exit 0
`;

let workdir: string;
let stubLog: string;

function runPromote(env: Record<string, string>) {
  const result = spawnSync("bash", [promoteScript, "wcs-rg"], {
    encoding: "utf8",
    timeout: 20_000,
    env: {
      ...process.env,
      PATH: `${workdir}${delimiter}${process.env.PATH ?? ""}`,
      STUB_LOG: stubLog,
      STUB_APP: "wcs-web",
      STUB_ACTIVE: "",
      ...env,
    },
  });
  const calls = readFileSync(stubLog, "utf8").trim().split("\n");
  return { ...result, calls };
}

beforeEach(() => {
  workdir = mkdtempSync(join(tmpdir(), "wcs-promote-"));
  stubLog = join(workdir, "az-calls.log");
  writeFileSync(join(workdir, "az"), stubAz, { mode: 0o755 });
});

afterEach(() => {
  rmSync(workdir, { recursive: true, force: true });
});

describe("F-03 promote.sh", () => {
  it("F-03 AC-042 gives the staging revision 100% and deactivates the revisions left without traffic", () => {
    const result = runPromote({
      STUB_STAGING: "wcs-web--abcdef0-1",
      STUB_ACTIVE: "wcs-web--1111111-1 wcs-web--abcdef0-1 wcs-web--2222222-1",
    });

    expect(result.status).toBe(0);
    expect(result.calls).toContain(
      "containerapp ingress traffic show -n wcs-web -g wcs-rg --query [?label == 'staging'].revisionName | [0] -o tsv",
    );
    expect(result.calls).toContain(
      "containerapp revision list -n wcs-web -g wcs-rg --query [?properties.active].name -o tsv",
    );
    expect(result.calls).toContain(
      "containerapp ingress traffic set -n wcs-web -g wcs-rg --revision-weight wcs-web--abcdef0-1=100 -o none",
    );
    const deactivated = result.calls.filter((c) => c.includes("deactivate"));
    expect(deactivated).toEqual([
      "containerapp revision deactivate -n wcs-web -g wcs-rg --revision wcs-web--1111111-1 -o none",
      "containerapp revision deactivate -n wcs-web -g wcs-rg --revision wcs-web--2222222-1 -o none",
    ]);
    const set = result.calls.findIndex((c) => c.includes("traffic set"));
    const first = result.calls.findIndex((c) => c.includes("deactivate"));
    expect(first).toBeGreaterThan(set);
    expect(result.stdout).toContain("Promoted wcs-web--abcdef0-1");
  });

  it("F-03 AC-042 deactivates nothing when the staging revision is the only active one", () => {
    const result = runPromote({
      STUB_STAGING: "wcs-web--abcdef0-1",
      STUB_ACTIVE: "wcs-web--abcdef0-1",
    });

    expect(result.status).toBe(0);
    expect(result.calls).toContain(
      "containerapp ingress traffic set -n wcs-web -g wcs-rg --revision-weight wcs-web--abcdef0-1=100 -o none",
    );
    expect(result.calls.join("\n")).not.toMatch(/deactivate/);
  });

  it("F-03 AC-043 stops with a message and changes nothing when no revision is labelled staging", () => {
    const result = runPromote({ STUB_STAGING: "" });

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("labelled staging");
    expect(result.stderr).toContain("nothing changed");
    expect(result.calls.join("\n")).not.toMatch(/traffic set|deactivate/);
  });

  it("F-03 AC-043 stops with a message and changes nothing when there is no web app", () => {
    const result = runPromote({ STUB_APP: "" });

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("nothing to promote");
    expect(result.calls.join("\n")).not.toMatch(/traffic|deactivate/);
  });
});
