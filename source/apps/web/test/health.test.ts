// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GET } from "../app/api/health/route";

const routeSource = readFileSync(
  new URL("../app/api/health/route.ts", import.meta.url),
  "utf8",
);

describe("@wcs/web health route", () => {
  it("F-03 AC-008 answers 200 with a static JSON body", async () => {
    const response = GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/^application\/json/);
    expect(await response.json()).toEqual({ status: "ok" });
  });

  it("F-03 AC-008 exposes no configuration, version or secret in the body", async () => {
    const body = await GET().text();
    expect(body).not.toMatch(
      /version|node|next|env|key|secret|token|password|connection|cosmos|blob|stripe/i,
    );
  });

  it("F-03 AC-008 reads no database, storage or configuration", () => {
    expect(routeSource).not.toMatch(/\bimport\b|\brequire\(|process\.env/);
  });
});
