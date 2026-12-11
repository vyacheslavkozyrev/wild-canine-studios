import type { PolicyId } from "@wcs/core";
import type { Repositories } from "../src/index";

/** Publishes version "1" of the rules and the release, as the request names. */
export async function publishReleaseTexts(
  repositories: Repositories,
  version = "v0.1",
  at = "2026-12-03T18:00:00.000Z",
): Promise<void> {
  for (const policyId of ["rules", "release"] as const satisfies PolicyId[]) {
    await repositories.policyVersions.createDraft(
      {
        policyId,
        version,
        legalReview: "pending",
        title: { en: policyId, es: policyId },
        body: { en: `${policyId} ${version}`, es: `${policyId} ${version}` },
      },
      at,
    );
    await repositories.policyVersions.publish(policyId, version, "pending", at);
  }
}
