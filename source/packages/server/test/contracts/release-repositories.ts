import { describe, expect, it } from "vitest";
import type {
  ReleaseRepository,
  SignatureRequestRepository,
} from "../../src/index";
import type { Make } from "./document-repositories";
import * as samples from "./samples";

// The contract suites of the release and signature request repositories
// (F-15): run against the in-memory implementations, the Cosmos DB ones on a
// fake container and, in the emulator run, Cosmos DB itself.

const first = <T>(list: readonly T[]): T => {
  const [item] = list;
  if (item === undefined) throw new Error("no sample documents");
  return item;
};

export const releaseContract = (make: Make<ReleaseRepository>) => {
  const putAll = async (repository: ReleaseRepository) => {
    for (const release of [...samples.releases].reverse()) {
      await repository.put(release);
    }
  };

  describe("F-15 release repository contract", () => {
    it("F-15 AC-011 reads a missing release as not found, and a written one back equal", async () => {
      const repository = await make();
      await putAll(repository);
      expect(await repository.get("release-missing")).toEqual({
        ok: true,
        value: null,
      });
      for (const release of samples.releases) {
        expect(await repository.get(release.id)).toEqual({
          ok: true,
          value: release,
        });
      }
    });

    it("F-15 AC-039 deletes a release, and a missing one is not an error", async () => {
      const repository = await make();
      await putAll(repository);
      const [target, other] = samples.releases;
      if (!target || !other) throw new Error("no sample documents");
      for (let i = 0; i < 2; i++) {
        expect(await repository.delete(target.id)).toEqual({
          ok: true,
          value: null,
        });
      }
      expect(await repository.get(target.id)).toEqual({
        ok: true,
        value: null,
      });
      expect(await repository.get(other.id)).toEqual({
        ok: true,
        value: other,
      });
    });

    it("F-15 AC-011 lists the releases of a booking, oldest signed first, and none for another", async () => {
      const repository = await make();
      await putAll(repository);
      expect(await repository.listByBooking("booking-a")).toEqual({
        ok: true,
        value: samples.releases.slice(0, 2),
      });
      expect(await repository.listByBooking("booking-none")).toEqual({
        ok: true,
        value: [],
      });
    });

    it("F-23 AC-033 lists every release in one read, oldest signed first then by id, and none when empty", async () => {
      const repository = await make();
      expect(await repository.list()).toEqual({ ok: true, value: [] });
      await putAll(repository);
      const [one, two, three] = samples.releases;
      expect(await repository.list()).toEqual({
        ok: true,
        value: [one, three, two],
      });
    });

    it("F-15 AC-039 marks the copy as sent once and keeps the first time", async () => {
      const repository = await make();
      await putAll(repository);
      const target = first(samples.releases);
      const marked = await repository.markCopySent(
        target.id,
        "2026-12-11T09:00:00.000Z",
      );
      const expected = {
        ...target,
        copySentAt: "2026-12-11T09:00:00.000Z",
        updatedAt: "2026-12-11T09:00:00.000Z",
      };
      expect(marked).toEqual({ ok: true, value: expected });
      expect(
        await repository.markCopySent(target.id, "2026-12-12T09:00:00.000Z"),
      ).toEqual({ ok: true, value: expected });
      expect(await repository.get(target.id)).toEqual({
        ok: true,
        value: expected,
      });
    });

    it("F-15 AC-039 marks no copy for a release that is not stored", async () => {
      const repository = await make();
      expect(
        await repository.markCopySent(
          "release-missing",
          "2026-12-11T09:00:00.000Z",
        ),
      ).toEqual({ ok: true, value: null });
    });
  });
};

export const signatureRequestContract = (
  make: Make<SignatureRequestRepository>,
) => {
  const putAll = async (repository: SignatureRequestRepository) => {
    for (const request of [...samples.signatureRequests].reverse()) {
      await repository.put(request);
    }
  };
  const signed = (id: string) => {
    const pending = samples.signatureRequests.find((r) => r.id === id);
    if (pending === undefined) throw new Error("no sample documents");
    return { ...pending, status: "signed" as const, releaseId: "release-1" };
  };

  describe("F-15 signature request repository contract", () => {
    it("F-15 AC-014 reads a missing request as not found, and a written one back equal", async () => {
      const repository = await make();
      await putAll(repository);
      expect(await repository.get("request-missing")).toEqual({
        ok: true,
        value: null,
      });
      for (const request of samples.signatureRequests) {
        expect(await repository.get(request.id)).toEqual({
          ok: true,
          value: request,
        });
      }
    });

    it("F-15 AC-014 finds a request by its token hash, and none for an unknown hash", async () => {
      const repository = await make();
      await putAll(repository);
      expect(await repository.getByTokenHash("hash-request-3")).toEqual({
        ok: true,
        value: samples.signatureRequests[2],
      });
      expect(await repository.getByTokenHash("hash-unknown")).toEqual({
        ok: true,
        value: null,
      });
    });

    it("F-15 AC-014 lists the requests of a booking, oldest first, and none for another", async () => {
      const repository = await make();
      await putAll(repository);
      expect(await repository.listByBooking("booking-a")).toEqual({
        ok: true,
        value: samples.signatureRequests.slice(0, 2),
      });
      expect(await repository.listByBooking("booking-none")).toEqual({
        ok: true,
        value: [],
      });
    });

    it("F-15 AC-022 stores the signing of a pending request", async () => {
      const repository = await make();
      await putAll(repository);
      const done = signed("request-1");
      expect(await repository.putIfPending(done)).toEqual({
        ok: true,
        value: done,
      });
      expect(await repository.get("request-1")).toEqual({
        ok: true,
        value: done,
      });
    });

    it("F-15 AC-022 refuses a second signing as a conflict and keeps the first", async () => {
      const repository = await make();
      await putAll(repository);
      const done = signed("request-1");
      await repository.putIfPending(done);
      const again = { ...done, releaseId: "release-2" };
      expect(await repository.putIfPending(again)).toEqual({
        ok: false,
        error: { code: "conflict", documentType: "signatureRequest" },
      });
      expect(await repository.get("request-1")).toEqual({
        ok: true,
        value: done,
      });
    });

    it("F-15 AC-022 refuses a signing of a request that is not stored", async () => {
      const repository = await make();
      expect(await repository.putIfPending(signed("request-1"))).toEqual({
        ok: false,
        error: { code: "conflict", documentType: "signatureRequest" },
      });
      expect(await repository.get("request-1")).toEqual({
        ok: true,
        value: null,
      });
    });

    it("F-15 AC-022 lets only one of two signings at once win", async () => {
      const repository = await make();
      await putAll(repository);
      const results = await Promise.all([
        repository.putIfPending(signed("request-1")),
        repository.putIfPending({ ...signed("request-1"), releaseId: "other" }),
      ]);
      expect(results.filter((result) => result.ok)).toHaveLength(1);
    });

    it("F-15 AC-039 deletes a request, and a missing one is not an error", async () => {
      const repository = await make();
      await putAll(repository);
      expect(await repository.delete("request-1")).toEqual({
        ok: true,
        value: null,
      });
      expect(await repository.delete("request-1")).toEqual({
        ok: true,
        value: null,
      });
      expect(await repository.get("request-1")).toEqual({
        ok: true,
        value: null,
      });
      expect(await repository.get("request-2")).toEqual({
        ok: true,
        value: samples.signatureRequests[1],
      });
    });
  });
};
