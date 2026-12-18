import { describe, expect, it } from "vitest";
import type { ReviewRepository } from "../src/index";
import type { Make } from "./contracts/document-repositories";
import * as samples from "./contracts/samples";

// The contract suite of the review repository (F-22): run against the
// in-memory implementation and, in T008, the Cosmos DB one.

const first = <T>(list: readonly T[]): T => {
  const [item] = list;
  if (item === undefined) throw new Error("no sample documents");
  return item;
};

const conflict = {
  ok: false,
  error: { code: "conflict", documentType: "review" },
};

export const reviewContract = (make: Make<ReviewRepository>) => {
  const putAll = async (repository: ReviewRepository) => {
    for (const review of samples.reviews) await repository.put(review, null);
  };

  describe("F-22 review repository contract", () => {
    it("F-22 AC-040 reads a missing review as not found, and a written one back equal by id and by booking", async () => {
      const repository = await make();
      await putAll(repository);
      expect(await repository.get("review-none")).toEqual({
        ok: true,
        value: null,
      });
      expect(await repository.getByBooking("booking-none")).toEqual({
        ok: true,
        value: null,
      });
      for (const review of samples.reviews) {
        expect(await repository.get(review.id)).toEqual({
          ok: true,
          value: review,
        });
        expect(await repository.getByBooking(review.bookingId)).toEqual({
          ok: true,
          value: review,
        });
      }
    });

    it("F-22 AC-040 finds a review by its token hash, and none for an unknown hash", async () => {
      const repository = await make();
      await putAll(repository);
      for (const review of samples.reviews) {
        expect(
          await repository.getByTokenHash(review.invitationTokenHash),
        ).toEqual({ ok: true, value: review });
      }
      expect(await repository.getByTokenHash("hash-unknown")).toEqual({
        ok: true,
        value: null,
      });
    });

    it("F-22 AC-040 lists every review", async () => {
      const repository = await make();
      expect(await repository.list()).toEqual({ ok: true, value: [] });
      await putAll(repository);
      const listed = await repository.list();
      expect(listed.ok && listed.value).toHaveLength(samples.reviews.length);
    });

    it("F-22 AC-042 refuses a create of a review already stored, and a replace of one not stored", async () => {
      const repository = await make();
      const review = first(samples.reviews);
      await repository.put(review, null);
      expect(await repository.put(review, null)).toEqual(conflict);
      expect(
        await repository.put(
          { ...review, id: "review-new", bookingId: "n" },
          1,
        ),
      ).toEqual(conflict);
    });

    it("F-22 AC-042 replaces only on the stored version, and refuses a stale one", async () => {
      const repository = await make();
      const review = first(samples.reviews);
      await repository.put(review, null);
      const changed = {
        ...review,
        updatedAt: "2026-12-13T10:00:00.000Z",
        version: 2,
      };
      expect(await repository.put(changed, 1)).toEqual({
        ok: true,
        value: changed,
      });
      const stale = {
        ...review,
        updatedAt: "2026-12-14T10:00:00.000Z",
        version: 2,
      };
      expect(await repository.put(stale, 1)).toEqual(conflict);
      expect(await repository.get(review.id)).toEqual({
        ok: true,
        value: changed,
      });
    });

    it("F-22 AC-043 stores one review when two submits with the same expected version run together", async () => {
      const repository = await make();
      const review = first(samples.reviews);
      await repository.put(review, null);
      const [one, two] = await Promise.all([
        repository.put({ ...review, status: "published", version: 2 }, 1),
        repository.put({ ...review, status: "removed", version: 2 }, 1),
      ]);
      expect([one.ok, two.ok].filter(Boolean)).toHaveLength(1);
    });
  });
};
