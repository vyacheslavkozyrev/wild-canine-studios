import { describe, expect, it } from "vitest";
import type { PolicyDraftInput } from "@wcs/core";
import type { PolicyVersionRepository } from "../../src/index";
import type { Make } from "./document-repositories";

// The contract suite of the policy version repository (F-07 AC-006, F-08
// AC-036, AC-041), a function taking a factory of empty repositories, like the
// other suites.

const created = "2026-12-05T10:00:00.000Z";
const published = "2026-12-06T10:00:00.000Z";

const draft = (
  version: string,
  policyId: PolicyDraftInput["policyId"] = "booking",
): PolicyDraftInput => ({
  policyId,
  version,
  legalReview: "pending",
  title: { en: "Booking policy", es: "Política de reservas" },
  body: { en: "Sample text.", es: "Texto de ejemplo." },
});

async function createAndPublish(
  repository: PolicyVersionRepository,
  ...versions: string[]
): Promise<void> {
  for (const version of versions) {
    await repository.createDraft(draft(version), created);
    await repository.publish("booking", version, "pending", published);
  }
}

type Change = (
  repository: PolicyVersionRepository,
) => Promise<{ ok: boolean; error?: { code: string } }>;

export function policyVersionContract(
  make: Make<PolicyVersionRepository>,
): void {
  describe("F-07 policy version repository contract", () => {
    it("F-07 AC-006 reads a missing version as not found, not an error", async () => {
      const repository = await make();
      expect(await repository.get("booking", "v0.1")).toEqual({
        ok: true,
        value: null,
      });
      expect(await repository.list("booking")).toEqual({ ok: true, value: [] });
    });

    it("F-07 AC-006 reads back a written draft and a replaced draft equal", async () => {
      const repository = await make();
      const written = await repository.createDraft(draft("v0.1"), created);
      if (!written.ok) throw new Error("draft refused");
      expect(written.value.status).toBe("draft");
      expect(await repository.get("booking", "v0.1")).toEqual(written);
      const input = { ...draft("v0.1"), legalReview: "reviewed" as const };
      const replaced = await repository.replaceDraft(input, published);
      if (!replaced.ok) throw new Error("replace refused");
      expect(replaced.value.legalReview).toBe("reviewed");
      expect(await repository.get("booking", "v0.1")).toEqual(replaced);
    });

    it("F-07 AC-005 publishes the draft and retires the previous version together", async () => {
      const repository = await make();
      await createAndPublish(repository, "v0.1");
      await repository.createDraft(draft("v0.2"), created);
      const result = await repository.publish(
        "booking",
        "v0.2",
        "pending",
        published,
      );
      if (!result.ok) throw new Error("publish refused");
      expect(result.value.published).toMatchObject({
        status: "published",
        publishedAt: published,
      });
      expect(result.value.retired).toMatchObject({ version: "v0.1" });
      expect(await repository.list("booking")).toEqual({
        ok: true,
        value: [result.value.retired, result.value.published],
      });
    });

    it("F-07 AC-006 lists one policy's versions by version, number by number", async () => {
      const repository = await make();
      await createAndPublish(repository, "v0.9", "v0.10");
      await repository.createDraft(draft("v1.0"), created);
      await repository.createDraft(draft("v0.1", "privacy"), created);
      const listed = await repository.list("booking");
      if (!listed.ok) throw new Error("list failed");
      expect(listed.value.map((v) => [v.version, v.status])).toEqual([
        ["v0.9", "retired"],
        ["v0.10", "published"],
        ["v1.0", "draft"],
      ]);
    });

    const refusals: readonly [string, boolean, Change][] = [
      ["draft_exists", true, (r) => r.createDraft(draft("v0.4"), created)],
      ["invalid_version", false, (r) => r.createDraft(draft("0.3"), created)],
      [
        "required",
        true,
        (r) =>
          r.replaceDraft(
            { ...draft("v0.3"), body: { en: "", es: "" } },
            created,
          ),
      ],
      [
        "version_not_greater",
        false,
        (r) => r.createDraft(draft("v0.2"), created),
      ],
      ["not_a_draft", false, (r) => r.replaceDraft(draft("v0.2"), created)],
      ["not_a_draft", false, (r) => r.replaceDraft(draft("v0.1"), created)],
      ["not_found", false, (r) => r.replaceDraft(draft("v0.3"), created)],
      [
        "not_a_draft",
        false,
        (r) => r.publish("booking", "v0.2", "pending", published),
      ],
      [
        "not_a_draft",
        false,
        (r) => r.publish("booking", "v0.1", "pending", published),
      ],
      [
        "not_found",
        true,
        (r) => r.publish("booking", "v0.9", "pending", published),
      ],
    ];

    it.each(refusals)(
      "F-07 AC-006 a change refused with %s leaves the stored versions unchanged",
      async (code, withDraft, change) => {
        const repository = await make();
        await createAndPublish(repository, "v0.1", "v0.2");
        if (withDraft) await repository.createDraft(draft("v0.3"), created);
        const before = await repository.list("booking");
        expect(await change(repository)).toMatchObject({
          ok: false,
          error: { code },
        });
        expect(await repository.list("booking")).toEqual(before);
      },
    );
  });

  describe("F-08 policy version repository contract", () => {
    it.each(["pending", "reviewed"] as const)(
      "F-08 AC-041 publishes a draft with the legal review %s chosen at publish",
      async (legalReview) => {
        const repository = await make();
        const other = legalReview === "pending" ? "reviewed" : "pending";
        await repository.createDraft(
          { ...draft("v0.1"), legalReview: other },
          created,
        );
        const result = await repository.publish(
          "booking",
          "v0.1",
          legalReview,
          published,
        );
        if (!result.ok) throw new Error("publish refused");
        expect(result.value.published).toMatchObject({
          status: "published",
          legalReview,
        });
        expect(await repository.get("booking", "v0.1")).toEqual({
          ok: true,
          value: result.value.published,
        });
      },
    );

    it.each<[string, unknown]>([
      ["an unknown state", "approved"],
      ["no value", undefined],
      ["a value of another type", true],
    ])(
      "F-08 AC-041 refuses a publish with %s as the legal review and writes nothing",
      async (_name, legalReview) => {
        const repository = await make();
        await createAndPublish(repository, "v0.1");
        await repository.createDraft(draft("v0.2"), created);
        const before = await repository.list("booking");
        expect(
          await repository.publish("booking", "v0.2", legalReview, published),
        ).toMatchObject({
          ok: false,
          error: { code: "invalid_legal_review", path: ["legalReview"] },
        });
        expect(await repository.list("booking")).toEqual(before);
      },
    );

    it("F-08 AC-036 deletes a draft and returns it, leaving the other versions", async () => {
      const repository = await make();
      await createAndPublish(repository, "v0.1");
      const written = await repository.createDraft(draft("v0.2"), created);
      await repository.createDraft(draft("v0.2", "privacy"), created);
      const before = await repository.list("booking");
      if (!before.ok) throw new Error("list failed");
      expect(await repository.deleteDraft("booking", "v0.2")).toEqual(written);
      expect(await repository.get("booking", "v0.2")).toEqual({
        ok: true,
        value: null,
      });
      expect(await repository.list("booking")).toEqual({
        ok: true,
        value: before.value.filter(({ version }) => version !== "v0.2"),
      });
      const privacy = await repository.get("privacy", "v0.2");
      expect(privacy).toMatchObject({ ok: true, value: { status: "draft" } });
    });

    it("F-08 AC-036 accepts a new draft once the draft is discarded", async () => {
      const repository = await make();
      await createAndPublish(repository, "v0.1");
      await repository.createDraft(draft("v0.2"), created);
      await repository.deleteDraft("booking", "v0.2");
      const again = await repository.createDraft(draft("v0.2"), created);
      expect(again).toMatchObject({ ok: true, value: { status: "draft" } });
    });

    it.each<[string, string, boolean]>([
      ["not_a_draft", "v0.2", true],
      ["not_a_draft", "v0.1", true],
      ["not_found", "v0.9", true],
      ["not_found", "v0.3", false],
    ])(
      "F-08 AC-036 a discard refused with %s (%s) deletes nothing",
      async (code, version, withDraft) => {
        const repository = await make();
        await createAndPublish(repository, "v0.1", "v0.2");
        if (withDraft) await repository.createDraft(draft("v0.3"), created);
        const before = await repository.list("booking");
        expect(await repository.deleteDraft("booking", version)).toMatchObject({
          ok: false,
          error: { code },
        });
        expect(await repository.list("booking")).toEqual(before);
      },
    );
  });
}
