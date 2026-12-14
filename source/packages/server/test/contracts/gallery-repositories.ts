import { describe, expect, it } from "vitest";
import type { GalleryRepository } from "../../src/index";
import type { Make } from "./document-repositories";
import * as samples from "./samples";

// The contract suite of the gallery repository (F-18): run against the
// in-memory implementation, the Cosmos DB one on a fake container and, in the
// emulator run, Cosmos DB itself.

const first = <T>(list: readonly T[]): T => {
  const [item] = list;
  if (item === undefined) throw new Error("no sample documents");
  return item;
};

const conflict = {
  ok: false,
  error: { code: "conflict", documentType: "gallery" },
};

export const galleryContract = (make: Make<GalleryRepository>) => {
  const putAll = async (repository: GalleryRepository) => {
    for (const gallery of samples.galleries) {
      await repository.put(gallery, null);
    }
  };

  describe("F-18 gallery repository contract", () => {
    it("F-18 AC-004 reads a missing gallery as not found, and a written one back equal by booking", async () => {
      const repository = await make();
      await putAll(repository);
      expect(await repository.getByBooking("booking-none")).toEqual({
        ok: true,
        value: null,
      });
      for (const gallery of samples.galleries) {
        expect(await repository.getByBooking(gallery.bookingId)).toEqual({
          ok: true,
          value: gallery,
        });
      }
    });

    it("F-18 AC-004 finds a gallery by its link token hash, and none for an unknown hash", async () => {
      const repository = await make();
      await putAll(repository);
      for (const gallery of samples.galleries) {
        expect(
          await repository.getByLinkTokenHash(gallery.linkTokenHash),
        ).toEqual({ ok: true, value: gallery });
      }
      expect(await repository.getByLinkTokenHash("hash-unknown")).toEqual({
        ok: true,
        value: null,
      });
    });

    it("F-18 AC-044 refuses a create of a gallery already stored, and a replace of one not stored", async () => {
      const repository = await make();
      const gallery = first(samples.galleries);
      await repository.put(gallery, null);
      expect(await repository.put(gallery, null)).toEqual(conflict);
      expect(
        await repository.put(
          { ...gallery, id: "gallery-new", bookingId: "n" },
          1,
        ),
      ).toEqual(conflict);
    });

    it("F-18 AC-044 replaces only on the stored version, and refuses a stale one", async () => {
      const repository = await make();
      const gallery = first(samples.galleries);
      await repository.put(gallery, null);
      const changed = { ...gallery, passwordVersion: 2, version: 2 };
      expect(await repository.put(changed, 1)).toEqual({
        ok: true,
        value: changed,
      });
      const stale = { ...gallery, passwordVersion: 3, version: 2 };
      expect(await repository.put(stale, 1)).toEqual(conflict);
      expect(await repository.getByBooking(gallery.bookingId)).toEqual({
        ok: true,
        value: changed,
      });
    });

    it("F-18 AC-044 lets only one of two writes with the same expected version win", async () => {
      const repository = await make();
      const gallery = first(samples.galleries);
      await repository.put(gallery, null);
      const [one, two] = await Promise.all([
        repository.put({ ...gallery, passwordVersion: 2, version: 2 }, 1),
        repository.put({ ...gallery, passwordVersion: 3, version: 2 }, 1),
      ]);
      expect([one.ok, two.ok].filter(Boolean)).toHaveLength(1);
    });
  });
};
