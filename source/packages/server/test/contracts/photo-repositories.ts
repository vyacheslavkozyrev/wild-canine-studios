import { describe, expect, it } from "vitest";
import type { PhotoRepository } from "../../src/index";
import type { Make } from "./document-repositories";
import * as samples from "./samples";

// The contract suite of the photo repository (F-17): run against the
// in-memory implementation, the Cosmos DB one on a fake container and, in the
// emulator run, Cosmos DB itself.

const first = <T>(list: readonly T[]): T => {
  const [item] = list;
  if (item === undefined) throw new Error("no sample documents");
  return item;
};

export const photoContract = (make: Make<PhotoRepository>) => {
  const putAll = async (repository: PhotoRepository) => {
    for (const photo of [...samples.photos].reverse()) {
      await repository.put(photo, null);
    }
  };

  describe("F-17 photo repository contract", () => {
    it("F-17 AC-008 reads a missing photo as not found, and a written one back equal", async () => {
      const repository = await make();
      await putAll(repository);
      expect(await repository.get("photo-missing")).toEqual({
        ok: true,
        value: null,
      });
      for (const photo of samples.photos) {
        expect(await repository.get(photo.id)).toEqual({
          ok: true,
          value: photo,
        });
      }
    });

    it("F-17 AC-024 refuses a create of an id already stored, and a replace of one not stored", async () => {
      const repository = await make();
      const photo = first(samples.photos);
      await repository.put(photo, null);
      const conflict = {
        ok: false,
        error: { code: "conflict", documentType: "photo" },
      };
      expect(await repository.put(photo, null)).toEqual(conflict);
      expect(await repository.put({ ...photo, id: "photo-new" }, 1)).toEqual(
        conflict,
      );
    });

    it("F-17 AC-024 replaces only on the stored version, and refuses a stale one", async () => {
      const repository = await make();
      const photo = first(samples.photos);
      await repository.put(photo, null);
      const processing = { ...photo, state: "processing", version: 2 } as const;
      expect(await repository.put(processing, 1)).toEqual({
        ok: true,
        value: processing,
      });
      const stale = { ...photo, state: "failed", version: 2 } as const;
      expect(await repository.put(stale, 1)).toEqual({
        ok: false,
        error: { code: "conflict", documentType: "photo" },
      });
      expect(await repository.get(photo.id)).toEqual({
        ok: true,
        value: processing,
      });
    });

    it("F-17 AC-008 lists the photos of one booking, oldest first then by id, in pages", async () => {
      const repository = await make();
      await putAll(repository);
      const [one, two, three] = samples.photos;
      expect(
        await repository.listByBooking("booking-a", { offset: 0, limit: 10 }),
      ).toEqual({
        ok: true,
        value: { photos: [one, two, three], total: 3 },
      });
      expect(
        await repository.listByBooking("booking-a", { offset: 1, limit: 1 }),
      ).toEqual({
        ok: true,
        value: { photos: [two], total: 3 },
      });
      expect(
        await repository.listByBooking("booking-a", { offset: 5, limit: 2 }),
      ).toEqual({
        ok: true,
        value: { photos: [], total: 3 },
      });
      expect(
        await repository.listByBooking("booking-none", {
          offset: 0,
          limit: 10,
        }),
      ).toEqual({
        ok: true,
        value: { photos: [], total: 0 },
      });
    });

    it("F-17 AC-035 deletes a photo, and deleting one not stored is not an error", async () => {
      const repository = await make();
      await putAll(repository);
      const photo = first(samples.photos);
      expect(await repository.delete(photo.id)).toEqual({
        ok: true,
        value: null,
      });
      expect(await repository.get(photo.id)).toEqual({ ok: true, value: null });
      expect(await repository.delete(photo.id)).toEqual({
        ok: true,
        value: null,
      });
      expect(
        await repository.listByBooking("booking-a", { offset: 0, limit: 10 }),
      ).toMatchObject({ ok: true, value: { total: 2 } });
    });
  });
};
