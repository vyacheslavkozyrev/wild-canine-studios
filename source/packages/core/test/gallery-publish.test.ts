import { describe, expect, it } from "vitest";
import { canPublishGallery } from "../src/gallery-publish";
import type { PhotoCounts } from "../src/photo-documents";

const counts = (c: Partial<PhotoCounts>): PhotoCounts => ({
  uploading: 0,
  processing: 0,
  ready: 0,
  failed: 0,
  total: 0,
  ...c,
});

describe("F-18 AC-002 publish rule", () => {
  it("allows editing with every photo ready", () => {
    expect(
      canPublishGallery("in_editing", counts({ ready: 3, total: 3 })),
    ).toEqual({ ok: true });
  });

  it("refuses with no photo", () => {
    expect(canPublishGallery("in_editing", counts({}))).toEqual({
      ok: false,
      block: { reason: "no_photos" },
    });
  });

  it("names how many photos block it", () => {
    const result = canPublishGallery(
      "in_editing",
      counts({ ready: 2, uploading: 1, processing: 2, failed: 1, total: 6 }),
    );
    expect(result).toEqual({
      ok: false,
      block: {
        reason: "photos_not_ready",
        uploading: 1,
        processing: 2,
        failed: 1,
        blocking: 4,
      },
    });
  });

  it.each(["gallery_open", "confirmed", "delivered"] as const)(
    "refuses a booking in %s",
    (status) => {
      expect(canPublishGallery(status, counts({ ready: 1, total: 1 }))).toEqual(
        { ok: false, block: { reason: "not_in_editing" } },
      );
    },
  );
});
