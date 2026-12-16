import { describe, expect, it } from "vitest";
import {
  canDownload,
  canMoveZip,
  deliveredPhotoIds,
  ZIP_FAILURE_REASONS,
  ZIP_STATES,
  zipDownloadName,
  zipEntryNames,
  zipNeedsBuilding,
} from "../src/delivery-rules";

const closesAt = new Date("2026-12-20T06:00:00Z");
const gallery = {
  publishedAt: new Date("2026-12-01T00:00:00Z"),
  closesAt,
  deleteAfter: new Date("2027-06-01T00:00:00Z"),
};
const paid = { status: "paid" };

describe("F-20 AC-006 download needs a paid order", () => {
  it.each(["selecting", "awaiting_payment"])("refuses %s", (status) => {
    expect(
      canDownload({ status }, gallery, "delivered", new Date("2026-12-10Z")),
    ).toBe("not_paid");
  });
  it("allows a paid order", () => {
    expect(
      canDownload(paid, gallery, "delivered", new Date("2026-12-10Z")),
    ).toBe("allowed");
  });
});

describe("F-20 AC-007 AC-008 download needs an open gallery", () => {
  it.each([
    ["one ms before closing", new Date(closesAt.getTime() - 1), "allowed"],
    ["at closing", closesAt, "gallery_closed"],
    ["after closing", new Date(closesAt.getTime() + 1), "gallery_closed"],
  ])("%s", (_name, now, expected) => {
    expect(canDownload(paid, gallery, "delivered", now)).toBe(expected);
  });
  it("F-20 AC-007 not published", () => {
    expect(
      canDownload(
        paid,
        { ...gallery, publishedAt: undefined },
        "delivered",
        new Date("2026-12-10Z"),
      ),
    ).toBe("gallery_closed");
  });
  it("F-20 AC-007 a closed booking", () => {
    expect(canDownload(paid, gallery, "closed", new Date("2026-12-10Z"))).toBe(
      "gallery_closed",
    );
  });
  it("F-20 AC-008 reopenedUntil replaces closesAt", () => {
    const reopened = {
      ...gallery,
      reopenedUntil: new Date("2026-12-30T00:00:00Z"),
    };
    expect(
      canDownload(paid, reopened, "delivered", new Date("2026-12-25Z")),
    ).toBe("allowed");
  });
});

describe("F-20 AC-004 AC-033 the delivered list", () => {
  it("is the chosen photos of a paid order", () => {
    expect(
      deliveredPhotoIds({ status: "paid", chosenPhotoIds: ["a", "b"] }),
    ).toEqual(["a", "b"]);
  });
  it.each(["selecting", "awaiting_payment"])("is empty when %s", (status) => {
    expect(deliveredPhotoIds({ status, chosenPhotoIds: ["a"] })).toEqual([]);
  });
});

describe("F-20 AC-014 zip entry names", () => {
  it.each([
    [
      ["a.jpg", "b.jpg"],
      ["a.jpg", "b.jpg"],
    ],
    [
      ["a.jpg", "a.jpg", "a.jpg"],
      ["a.jpg", "a-2.jpg", "a-3.jpg"],
    ],
    [
      ["A.JPG", "a.jpg"],
      ["A.JPG", "a-2.jpg"],
    ],
    [
      ["noext", "noext"],
      ["noext", "noext-2"],
    ],
    [
      ["a.jpg", "a-2.jpg", "a.jpg"],
      ["a.jpg", "a-2.jpg", "a-3.jpg"],
    ],
    [
      ["../../etc/passwd", "C:\\x\\y.png"],
      ["passwd", "y.png"],
    ],
    [['a<b>:"|?*.jpg'], ["a_b______.jpg"]],
    [
      ["", "...", "dir/"],
      ["photo", "photo-2", "photo-3"],
    ],
    [["tab\tname.jpg"], ["tab_name.jpg"]],
  ])("%j", (input, expected) => {
    expect(zipEntryNames(input.map((fileName) => ({ fileName })))).toEqual(
      expected,
    );
  });
});

describe("F-20 AC-017 AC-018 zip state machine", () => {
  const legal = new Set([
    "none>preparing",
    "preparing>ready",
    "preparing>failed",
    "failed>preparing",
  ]);
  for (const from of ZIP_STATES) {
    for (const to of ZIP_STATES) {
      it(`${from} to ${to}`, () => {
        expect(canMoveZip(from, to)).toBe(legal.has(`${from}>${to}`));
      });
    }
  }
  it("only a preparing zip is built", () => {
    expect(ZIP_STATES.filter(zipNeedsBuilding)).toEqual(["preparing"]);
  });
  it("failure codes are a fixed list", () => {
    expect(ZIP_FAILURE_REASONS).toEqual([
      "original_missing",
      "storage_error",
      "unexpected",
    ]);
  });
});

describe("F-20 AC-020 zip download name", () => {
  it("uses the studio and the session date", () => {
    const name = zipDownloadName("2026-12-05");
    expect(name.ok && name.value).toBe("wild-canine-studios-2026-12-05.zip");
  });
  it("rejects a malformed date", () => {
    expect(zipDownloadName("x/../y").ok).toBe(false);
  });
});
