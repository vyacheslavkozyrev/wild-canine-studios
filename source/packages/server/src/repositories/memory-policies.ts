import {
  compareVersions,
  createDraft,
  discardDraft,
  editDraft,
  policyVersionId,
  publishDraft,
  type PolicyId,
  type PolicyVersionDocument,
} from "@wcs/core";
import type { PolicyVersionRepository } from "./types.js";

// The in-memory policy version repository (architecture decision 30). It
// applies the `core` rules to the stored versions of the policy and writes
// only when they allow the change; a publish writes both documents at once,
// and a discarded draft is deleted. It keeps its own copies, as the other
// in-memory repositories do.

export function createMemoryPolicyVersionRepository(): PolicyVersionRepository {
  const stored = new Map<string, PolicyVersionDocument>();

  const versionsOf = (policyId: PolicyId) =>
    [...stored.values()]
      .filter((document) => document.policyId === policyId)
      .sort((a, b) => compareVersions(a.version, b.version));

  const write = (...documents: PolicyVersionDocument[]) => {
    for (const document of documents) {
      stored.set(document.id, structuredClone(document));
    }
  };

  return {
    list: async (policyId) => ({
      ok: true,
      value: structuredClone(versionsOf(policyId)),
    }),
    get: async (policyId, version) => ({
      ok: true,
      value: structuredClone(
        stored.get(policyVersionId(policyId, version)) ?? null,
      ),
    }),
    createDraft: async (input, now) => {
      const draft = createDraft(versionsOf(input.policyId), input, now);
      if (draft.ok) write(draft.value);
      return structuredClone(draft);
    },
    replaceDraft: async (input, now) => {
      const draft = editDraft(versionsOf(input.policyId), input, now);
      if (draft.ok) write(draft.value);
      return structuredClone(draft);
    },
    publish: async (policyId, version, legalReview, now) => {
      const result = publishDraft(
        versionsOf(policyId),
        version,
        legalReview,
        now,
      );
      if (result.ok) {
        const { published, retired } = result.value;
        write(published, ...(retired === undefined ? [] : [retired]));
      }
      return structuredClone(result);
    },
    deleteDraft: async (policyId, version) => {
      const draft = discardDraft(versionsOf(policyId), version);
      if (draft.ok) stored.delete(draft.value.id);
      return structuredClone(draft);
    },
  };
}
