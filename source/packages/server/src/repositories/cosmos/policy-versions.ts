import {
  compareVersions,
  createDraft,
  discardDraft,
  editDraft,
  policyVersionId,
  publishDraft,
  validatePolicyVersion,
  type PolicyId,
  type PolicyVersionDocument,
} from "@wcs/core";
import type { PolicyVersionRepository, RepositoryResult } from "../types";
import { stored } from "./documents";
import {
  COSMOS_CONTAINERS,
  type CosmosBatchResponse,
  type CosmosDatabase,
  type CosmosReplaceOperation,
} from "./sdk";

// The Cosmos DB policy version repository (F-07 AC-005, AC-007). Like the
// in-memory one, it reads the policy's versions, applies the `core` rule and
// writes only what the rule allows. A publish replaces the draft and the
// previous published version in one transactional batch in the
// `policyVersion` partition of `content`: both are written, or neither is. A
// discarded draft is removed by a point delete in the same partition.

const TYPE = "policyVersion";

const isSuccess = (code: number) => code >= 200 && code < 300;

/** Written only when every operation reports success; a missing result is a failure. */
const succeeded = ({ code, result }: CosmosBatchResponse, operations: number) =>
  (code === undefined || isSuccess(code)) &&
  result?.length === operations &&
  result.every(({ statusCode }) => isSuccess(statusCode));

const unavailable = {
  ok: false,
  error: { code: "unavailable", documentType: TYPE },
} as const;

const replace = (document: PolicyVersionDocument): CosmosReplaceOperation => ({
  operationType: "Replace",
  id: document.id,
  resourceBody: document,
});

export function createCosmosPolicyVersionRepository(
  database: CosmosDatabase,
): PolicyVersionRepository {
  const documents = stored(database, "content", TYPE, validatePolicyVersion);
  const container = database.container(COSMOS_CONTAINERS.content.id);

  const list = async (
    policyId: PolicyId,
  ): Promise<RepositoryResult<PolicyVersionDocument[]>> => {
    const listed = await documents.query({
      query: "SELECT * FROM c WHERE c.type = @type AND c.policyId = @policyId",
      parameters: [
        { name: "@type", value: TYPE },
        { name: "@policyId", value: policyId },
      ],
    });
    if (!listed.ok) return listed;
    const sorted = listed.value.sort((a, b) =>
      compareVersions(a.version, b.version),
    );
    return { ok: true, value: sorted };
  };

  return {
    list,
    get: (policyId, version) =>
      documents.get(policyVersionId(policyId, version)),
    createDraft: async (input, now) => {
      const versions = await list(input.policyId);
      if (!versions.ok) return versions;
      const draft = createDraft(versions.value, input, now);
      return draft.ok ? documents.put(draft.value) : draft;
    },
    replaceDraft: async (input, now) => {
      const versions = await list(input.policyId);
      if (!versions.ok) return versions;
      const draft = editDraft(versions.value, input, now);
      return draft.ok ? documents.put(draft.value) : draft;
    },
    publish: async (policyId, version, legalReview, now) => {
      const versions = await list(policyId);
      if (!versions.ok) return versions;
      const result = publishDraft(versions.value, version, legalReview, now);
      if (!result.ok) return result;
      const { published, retired } = result.value;
      const written =
        retired === undefined ? [published] : [published, retired];
      try {
        const response = await container.items.batch(
          written.map(replace),
          TYPE,
        );
        return succeeded(response, written.length) ? result : unavailable;
      } catch {
        return unavailable;
      }
    },
    deleteDraft: async (policyId, version) => {
      const versions = await list(policyId);
      if (!versions.ok) return versions;
      const draft = discardDraft(versions.value, version);
      if (!draft.ok) return draft;
      try {
        await container.item(draft.value.id, TYPE).delete();
        return draft;
      } catch {
        return unavailable;
      }
    },
  };
}
