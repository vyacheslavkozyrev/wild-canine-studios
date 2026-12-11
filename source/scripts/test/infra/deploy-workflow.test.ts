import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parse } from "yaml";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const workflowFile = join(repo, ".github", "workflows", "deploy.yml");
const workflowText = readFileSync(workflowFile, "utf8");
const deployScript = join(repo, "infra", "scripts", "deploy-web.sh");

type Strings = Record<string, string>;
type Step = Partial<Record<"uses" | "run" | "working-directory", string>> & {
  with?: Strings;
  env?: Strings;
};
type Job = { needs?: string; permissions?: Strings; steps: Step[] };
type Workflow = Record<"on" | "permissions" | "concurrency", unknown> & {
  jobs: Record<string, Job>;
};

const workflow = parse(workflowText) as Workflow;
const allSteps = Object.values(workflow.jobs).flatMap((job) => job.steps);
const job = (name: string): Job => workflow.jobs[name] ?? { steps: [] };

describe("F-03 deploy workflow", () => {
  it("F-03 AC-036 runs on push to main only", () => {
    expect(workflow.on).toEqual({ push: { branches: ["main"] } });
  });

  it("F-03 AC-036 check runs task-check.sh after npm ci with Node.js from .nvmrc and Bicep installed", () => {
    const steps = job("check").steps;
    const node = steps.find((s) => s.uses?.startsWith("actions/setup-node@"));
    expect(node?.with?.["node-version-file"]).toBe("source/.nvmrc");
    const commands = steps.map((step) => step.run ?? "");
    const ci = steps.findIndex((step) => step.run === "npm ci");
    expect(steps[ci]?.["working-directory"]).toBe("source");
    expect(commands).toContain("az bicep install");
    const check = commands.indexOf("source/scripts/task-check.sh");
    expect(check).toBeGreaterThan(ci);
  });

  it("F-03 AC-036 build needs check and deploy needs build", () => {
    expect(Object.keys(workflow.jobs)).toEqual(["check", "build", "deploy"]);
    expect(job("build").needs).toBe("check");
    expect(job("deploy").needs).toBe("build");
  });

  it("F-03 AC-037 builds the image from the web Dockerfile and pushes it tagged with the commit SHA", () => {
    const push = job("build").steps.find((s) => s.run?.includes("docker push"));
    expect(push?.env?.["SHA"]).toBe("${{ github.sha }}");
    expect(push?.run).toContain('image="$server/web:$SHA"');
    expect(push?.run).toContain(
      'docker build -f source/apps/web/Dockerfile -t "$image" source/',
    );
    expect(push?.run).toContain('docker push "$image"');
    expect(workflowText).not.toMatch(/:latest\b/);
  });

  it.each(["build", "deploy"])(
    "F-03 AC-038 %s signs in with OIDC from repository variables and no client secret",
    (name) => {
      expect(job(name).permissions).toEqual({
        contents: "read",
        "id-token": "write",
      });
      const login = job(name).steps.find((s) => s.uses?.startsWith("azure/"));
      expect(login?.with).toEqual({
        "client-id": "${{ vars.AZURE_CLIENT_ID }}",
        "tenant-id": "${{ vars.AZURE_TENANT_ID }}",
        "subscription-id": "${{ vars.AZURE_SUBSCRIPTION_ID }}",
      });
    },
  );

  it("F-03 AC-038 deploy runs deploy-web.sh with the new image and deploys the jobs package", () => {
    const script = job("deploy").steps.find((step) =>
      step.run?.startsWith("infra/scripts/deploy-web.sh"),
    );
    expect(script?.env).toEqual({
      RESOURCE_GROUP: "${{ vars.AZURE_RESOURCE_GROUP }}",
      IMAGE: "${{ needs.build.outputs.image }}",
      ADMIN_EMAIL: "${{ secrets.ADMIN_EMAIL }}",
    });
    const deploy = job("deploy")
      .steps.map((step) => step.run)
      .join("\n");
    expect(deploy).toContain("npm run build -w @wcs/jobs");
    // F-15 decision 42: `core` and `server` are compiled before the jobs build.
    expect(deploy.indexOf("npm run build:packages")).toBeGreaterThanOrEqual(0);
    expect(deploy.indexOf("npm run build:packages")).toBeLessThan(
      deploy.indexOf("npm run build -w @wcs/jobs"),
    );
    expect(deploy).toContain("npm ci --omit=dev -w @wcs/jobs");
    expect(deploy).toContain('cp -RL node_modules "$pkg/"');
    expect(deploy).toContain("az functionapp deployment source config-zip");
  });

  it("F-03 AC-039 has least permissions per job and runs one deployment at a time without cancelling", () => {
    expect(workflow.permissions).toEqual({});
    expect(job("check").permissions).toEqual({ contents: "read" });
    expect(workflow.concurrency).toEqual({
      group: "deploy-production",
      "cancel-in-progress": false,
    });
  });

  it("F-03 AC-039 pins every action to a full commit SHA", () => {
    const uses = allSteps.flatMap((step) => (step.uses ? [step.uses] : []));
    expect(uses.length).toBeGreaterThanOrEqual(5);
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
    // A long base64 run, once the 40-hex action SHAs are taken out.
    const unpinned = workflowText.replace(/@[0-9a-f]{40}\b/g, "@");
    expect(unpinned).not.toMatch(/[A-Za-z0-9+/]{40,}/);
    expect(workflowText).not.toMatch(/client-secret|creds:/);
    expect(workflowText).not.toMatch(/echo[^\n]*\$\{\{\s*secrets/);
  });
});

// A stand-in for az: records every call, answers from the STUB_* variables.
const stubAz = `#!/usr/bin/env bash
printf '%s\\n' "$*" >> "$STUB_LOG"
case "$1 $2 $3" in
  "acr list "*) echo wcsacr ;;
  "acr repository show-tags") printf '%s\\n' $STUB_TAGS ;;
  "containerapp list "*) echo "\${STUB_APP:-}" ;;
  "containerapp revision list") echo "\${STUB_LIVE:-}" ;;
  "containerapp revision show") echo "\${STUB_LIVE_IMAGE:-}" ;;
  "containerapp show "*) echo "$STUB_APP.calm-sea.northcentralus.azurecontainerapps.io" ;;
esac
exit 0
`;

const newImage = "wcsacr.azurecr.io/web:ABCDEF0123456789";
const liveImage = "wcsacr.azurecr.io/web:1111111aaaa";
let workdir: string;
let stubLog: string;

function runStubbed(args: string[], env: Record<string, string>) {
  const result = spawnSync("bash", args, {
    encoding: "utf8",
    timeout: 20_000,
    env: {
      ...process.env,
      PATH: `${workdir}${delimiter}${process.env.PATH ?? ""}`,
      STUB_LOG: stubLog,
      GITHUB_RUN_ATTEMPT: "2",
      // Not inherited from the shell running the tests.
      ADMIN_EMAIL: "",
      ...env,
    },
  });
  const calls = readFileSync(stubLog, "utf8").trim().split("\n");
  const deployment = calls.find((call) => call.startsWith("deployment group"));
  return { status: result.status, stdout: result.stdout, calls, deployment };
}

beforeEach(() => {
  workdir = mkdtempSync(join(tmpdir(), "wcs-deploy-web-"));
  stubLog = join(workdir, "az-calls.log");
  writeFileSync(join(workdir, "az"), stubAz, { mode: 0o755 });
});

afterEach(() => {
  rmSync(workdir, { recursive: true, force: true });
});

describe("F-03 deploy-web.sh and image pruning", () => {
  it("F-03 AC-037 prunes web tags past the 10 newest but never the image of an active revision", () => {
    const prune = job("build").steps.find((s) => s.run?.includes("show-tags"));
    const result = runStubbed(["-e", "-c", prune?.run ?? "exit 1"], {
      RESOURCE_GROUP: "wcs-rg",
      STUB_APP: "wcs-web",
      STUB_LIVE: "wcsacr.azurecr.io/web:t11\nwcsacr.azurecr.io/web:t1",
      STUB_TAGS: Array.from({ length: 13 }, (_, i) => `t${i}`).join(" "),
    });

    expect(result.status).toBe(0);
    expect(result.calls.filter((call) => call.includes("delete"))).toEqual([
      "acr repository delete -n wcsacr --image web:t10 --yes",
      "acr repository delete -n wcsacr --image web:t12 --yes",
    ]);
  });

  it("F-03 AC-038 keeps the live revision and image, then adds the new revision at 0% labelled staging", () => {
    const result = runStubbed([deployScript, "wcs-rg", newImage], {
      STUB_APP: "wcs-web",
      STUB_LIVE: "wcs-web--1111111-1",
      STUB_LIVE_IMAGE: liveImage,
    });

    expect(result.status).toBe(0);
    expect(result.deployment).toContain("-g wcs-rg -n main");
    expect(result.deployment).toContain(join(repo, "infra", "main.bicepparam"));
    expect(result.deployment).toContain(
      `webImage=${liveImage} liveRevision=wcs-web--1111111-1`,
    );
    expect(result.calls).toContain(
      `containerapp update -n wcs-web -g wcs-rg --image ${newImage} --revision-suffix abcdef0-2 -o none`,
    );
    expect(result.calls).toContain(
      "containerapp revision label add -n wcs-web -g wcs-rg --label staging --revision wcs-web--abcdef0-2 --yes -o none",
    );
    expect(result.calls.join("\n")).not.toMatch(/ingress traffic|set-mode/);
    expect(result.stdout).toContain(
      "https://wcs-web---staging.calm-sea.northcentralus.azurecontainerapps.io",
    );
  });

  it("F-03 AC-038 deploys the new image directly when there is no web app yet", () => {
    const result = runStubbed([deployScript, "wcs-rg", newImage], {});

    expect(result.status).toBe(0);
    expect(result.deployment).toMatch(
      new RegExp(`webImage=${newImage} liveRevision= adminEmail= -o none$`),
    );
    expect(result.calls.some((call) => call.includes("update"))).toBe(false);
    expect(result.calls.some((call) => call.includes("label"))).toBe(false);
    expect(result.stdout).toContain("serves the live site directly");
  });
});

describe("F-08 admin account at deployment", () => {
  it("F-08 AC-046 deploy-web.sh passes the admin account from the environment to the template", () => {
    const result = runStubbed([deployScript, "wcs-rg", newImage], {
      ADMIN_EMAIL: "owner@example.com",
    });

    expect(result.status).toBe(0);
    expect(result.deployment).toMatch(
      new RegExp(
        `webImage=${newImage} liveRevision= adminEmail=owner@example\\.com -o none$`,
      ),
    );
  });

  it("F-08 AC-046 deploy-web.sh passes an empty admin account when the secret is not set", () => {
    const result = runStubbed([deployScript, "wcs-rg", newImage], {
      ADMIN_EMAIL: "",
    });

    expect(result.status).toBe(0);
    expect(result.deployment).toMatch(/ liveRevision= adminEmail= -o none$/);
  });
});
