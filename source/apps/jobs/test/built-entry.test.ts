import { execSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";

const jobsDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourceDir = resolve(jobsDir, "../..");
const entry = join(jobsDir, "dist", "index.js");
const stub = join(jobsDir, "test", "fixtures", "functions-core-stub.mjs");

// Vitest reads `@wcs/core` and `@wcs/server` from source, which hides what a
// built app does under Node.js (decision 42). This test builds `core`,
// `server` and `jobs` and loads the compiled entry in a plain `node` process,
// with no network and no host.
describe("jobs built entry under Node.js", () => {
  beforeAll(() => {
    execSync("npm run build:packages && npm run build -w @wcs/jobs", {
      cwd: sourceDir,
      stdio: "pipe",
      timeout: 240_000,
    });
    if (!existsSync(entry)) {
      throw new Error(`the build left no ${entry}: the jobs app cannot load`);
    }
  }, 300_000);

  it("F-15 AC-024 loads dist/index.js and registers the release-copy queue trigger", () => {
    const result = spawnSync(process.execPath, ["--import", stub, entry], {
      cwd: jobsDir,
      env: { PATH: process.env["PATH"] ?? "" },
      encoding: "utf8",
      timeout: 30_000,
    });

    expect(result.error, String(result.stderr)).toBeUndefined();
    expect(result.status, `${result.stderr}`.slice(-600)).toBe(0);
    const registered = result.stdout
      .split("\n")
      .filter((line) => line.startsWith("REGISTERED "))
      .map(
        (line) =>
          JSON.parse(line.slice("REGISTERED ".length)) as {
            name: string;
            bindings: Record<string, { type: string; queueName?: string }>;
          },
      );
    const trigger = registered.find((fn) => fn.name === "release-copy");
    expect(
      trigger,
      "the release-copy function was not registered",
    ).toBeDefined();
    const bindings = Object.values(trigger?.bindings ?? {});
    expect(
      bindings.some(
        (b) =>
          b.type.toLowerCase() === "queuetrigger" &&
          b.queueName === "release-copies",
      ),
    ).toBe(true);
  });

  it("F-16 AC-026 registers the hourly expire-deposits timer", () => {
    const result = spawnSync(process.execPath, ["--import", stub, entry], {
      cwd: jobsDir,
      env: { PATH: process.env["PATH"] ?? "" },
      encoding: "utf8",
      timeout: 30_000,
    });

    expect(result.status, `${result.stderr}`.slice(-600)).toBe(0);
    const registered = result.stdout
      .split("\n")
      .filter((line) => line.startsWith("REGISTERED "))
      .map(
        (line) =>
          JSON.parse(line.slice("REGISTERED ".length)) as {
            name: string;
            bindings: Record<string, { type: string; schedule?: string }>;
          },
      );
    expect(registered.map((fn) => fn.name)).toEqual(
      expect.arrayContaining(["release-copy", "expire-deposits"]),
    );
    const timer = registered.find((fn) => fn.name === "expire-deposits");
    const bindings = Object.values(timer?.bindings ?? {});
    expect(
      bindings.some(
        (b) =>
          b.type.toLowerCase() === "timertrigger" &&
          b.schedule === "0 0 * * * *",
      ),
    ).toBe(true);
  });

  it("F-17 AC-023 registers the photo-previews queue trigger", () => {
    const result = spawnSync(process.execPath, ["--import", stub, entry], {
      cwd: jobsDir,
      env: { PATH: process.env["PATH"] ?? "" },
      encoding: "utf8",
      timeout: 30_000,
    });

    expect(result.status, `${result.stderr}`.slice(-600)).toBe(0);
    const registered = result.stdout
      .split("\n")
      .filter((line) => line.startsWith("REGISTERED "))
      .map(
        (line) =>
          JSON.parse(line.slice("REGISTERED ".length)) as {
            name: string;
            bindings: Record<
              string,
              { type: string; queueName?: string; connection?: string }
            >;
          },
      );
    const trigger = registered.find((fn) => fn.name === "photo-preview");
    const bindings = Object.values(trigger?.bindings ?? {});
    expect(
      bindings.some(
        (b) =>
          b.type.toLowerCase() === "queuetrigger" &&
          b.queueName === "photo-previews" &&
          b.connection === "PHOTOS_QUEUE",
      ),
    ).toBe(true);
  });

  it("F-20 AC-018 registers the delivery-zip queue trigger", () => {
    const result = spawnSync(process.execPath, ["--import", stub, entry], {
      cwd: jobsDir,
      env: { PATH: process.env["PATH"] ?? "" },
      encoding: "utf8",
      timeout: 30_000,
    });

    expect(result.status, `${result.stderr}`.slice(-600)).toBe(0);
    const registered = result.stdout
      .split("\n")
      .filter((line) => line.startsWith("REGISTERED "))
      .map(
        (line) =>
          JSON.parse(line.slice("REGISTERED ".length)) as {
            name: string;
            bindings: Record<
              string,
              { type: string; queueName?: string; connection?: string }
            >;
          },
      );
    const trigger = registered.find((fn) => fn.name === "delivery-zip");
    const bindings = Object.values(trigger?.bindings ?? {});
    expect(
      bindings.some(
        (b) =>
          b.type.toLowerCase() === "queuetrigger" &&
          b.queueName === "delivery-zip" &&
          b.connection === "DELIVERY_QUEUE",
      ),
    ).toBe(true);
  });

  it("F-21 AC-051 registers the daily gallery-lifecycle timer", () => {
    const result = spawnSync(process.execPath, ["--import", stub, entry], {
      cwd: jobsDir,
      env: { PATH: process.env["PATH"] ?? "" },
      encoding: "utf8",
      timeout: 30_000,
    });

    expect(result.status, `${result.stderr}`.slice(-600)).toBe(0);
    const registered = result.stdout
      .split("\n")
      .filter((line) => line.startsWith("REGISTERED "))
      .map(
        (line) =>
          JSON.parse(line.slice("REGISTERED ".length)) as {
            name: string;
            bindings: Record<string, { type: string; schedule?: string }>;
          },
      );
    const timer = registered.find((fn) => fn.name === "gallery-lifecycle");
    const bindings = Object.values(timer?.bindings ?? {});
    expect(
      bindings.some(
        (b) =>
          b.type.toLowerCase() === "timertrigger" &&
          b.schedule === "0 0 3 * * *",
      ),
    ).toBe(true);
  });

  it("F-17 AC-021 the built server finds the watermark artwork", () => {
    const result = spawnSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        'import { readWatermarkArtwork } from "@wcs/server"; const r = await readWatermarkArtwork(); console.log("ARTWORK " + r.ok);',
      ],
      {
        cwd: jobsDir,
        env: { PATH: process.env["PATH"] ?? "" },
        encoding: "utf8",
        timeout: 30_000,
      },
    );
    expect(result.status, `${result.stderr}`.slice(-600)).toBe(0);
    expect(result.stdout).toContain("ARTWORK true");
  });
});
