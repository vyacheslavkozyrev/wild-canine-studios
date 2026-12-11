import { describe, expect, it } from "vitest";
import type { PolicyDraftInput, PolicyId } from "@wcs/core";
import {
  assertCurrentTexts,
  createMemoryRepositories,
  hashSigningToken,
  newSigningToken,
  releaseTexts,
  type Repositories,
} from "../src/index";

const now = "2026-12-06T12:00:00.000Z";

const draft = (policyId: PolicyId, version: string): PolicyDraftInput => ({
  policyId,
  version,
  legalReview: "pending",
  title: { en: `${policyId} title`, es: `${policyId} título` },
  body: {
    en: `${policyId} ${version} text`,
    es: `${policyId} ${version} texto`,
  },
});

async function publish(r: Repositories, id: PolicyId, version: string) {
  await r.policyVersions.createDraft(draft(id, version), now);
  await r.policyVersions.publish(id, version, "pending", now);
}

async function published(): Promise<Repositories> {
  const r = createMemoryRepositories();
  await publish(r, "rules", "v0.1");
  await publish(r, "release", "v0.1");
  return r;
}

const broken = (r: Repositories): Repositories => ({
  ...r,
  policyVersions: {
    ...r.policyVersions,
    list: async () => {
      throw new Error("down");
    },
  },
});

describe("signing tokens", () => {
  it("F-15 AC-014 a token is random and its hash is a stable digest", () => {
    const a = newSigningToken();
    const b = newSigningToken();
    expect(a.token).not.toBe(b.token);
    expect(a.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a.hash).toBe(hashSigningToken(a.token));
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(a.hash).not.toContain(a.token);
    expect(hashSigningToken("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
});

describe("releaseTexts", () => {
  it.each([
    ["en", "rules title", "rules v0.1 text"],
    ["es", "rules título", "rules v0.1 texto"],
  ] as const)(
    "F-15 AC-002 gives the published rules and release in %s",
    async (language, title, body) => {
      const result = await releaseTexts(await published(), language);
      expect(result).toMatchObject({
        ok: true,
        value: {
          rules: { version: "v0.1", title, body },
          release: { version: "v0.1" },
        },
      });
    },
  );

  it("F-15 AC-002 gives the new version after a publish", async () => {
    const r = await published();
    await publish(r, "rules", "v0.2");
    const result = await releaseTexts(r, "en");
    expect(result.ok && result.value.rules.version).toBe("v0.2");
  });

  it("F-15 AC-002 is unavailable when the store cannot be read", async () => {
    expect(await releaseTexts(broken(await published()), "en")).toEqual({
      ok: false,
      error: { code: "unavailable" },
    });
  });

  it.each(["rules", "release"] as const)(
    "F-15 AC-002 is unavailable when %s has none published",
    async (missing) => {
      const r = createMemoryRepositories();
      for (const id of ["rules", "release"] as const) {
        if (id !== missing) await publish(r, id, "v0.1");
      }
      expect(await releaseTexts(r, "en")).toEqual({
        ok: false,
        error: { code: "unavailable" },
      });
    },
  );
});

describe("assertCurrentTexts", () => {
  it("F-15 AC-004 accepts the published versions", async () => {
    expect(
      await assertCurrentTexts(await published(), {
        rules: "v0.1",
        release: "v0.1",
      }),
    ).toEqual({ ok: true });
  });

  it.each(["rules", "release"] as const)(
    "F-15 AC-004 refuses with text_changed when %s is no longer published",
    async (id) => {
      const r = await published();
      await publish(r, id, "v0.2");
      expect(
        await assertCurrentTexts(r, { rules: "v0.1", release: "v0.1" }),
      ).toEqual({ ok: false, error: { code: "text_changed" } });
    },
  );

  it("F-15 AC-004 refuses a version that never existed", async () => {
    expect(
      await assertCurrentTexts(await published(), {
        rules: "v9",
        release: "v0.1",
      }),
    ).toEqual({ ok: false, error: { code: "text_changed" } });
  });

  it("F-15 AC-004 is unavailable when the store cannot be read", async () => {
    expect(
      await assertCurrentTexts(broken(await published()), {
        rules: "v0.1",
        release: "v0.1",
      }),
    ).toEqual({ ok: false, error: { code: "unavailable" } });
  });
});
