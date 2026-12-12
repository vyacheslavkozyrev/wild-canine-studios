import { describe, expect, it } from "vitest";
import {
  PHOTO_FAILURE_REASONS,
  PHOTO_STATES,
  isAcceptedPhotoFile,
  originalBlobName,
  photoCounts,
  previewBlobName,
  validatePhotoDocument,
} from "../src/index";

const time = "2026-12-12T15:00:00.000Z";
const photo = {
  id: "p-1",
  type: "photo",
  bookingId: "b-1",
  fileName: "<b>IMG_1.heic</b>",
  sizeBytes: 4_000_000,
  contentType: "image/heic",
  state: "uploading",
  uploadedAt: time,
  updatedAt: time,
  version: 1,
};

describe("F-17 photo document", () => {
  it("F-17 AC-008 accepts a record with the file name stored as text", () => {
    const result = validatePhotoDocument(photo);
    expect(result.ok && result.value.fileName).toBe("<b>IMG_1.heic</b>");
  });

  it("F-17 AC-030 names the four states and the failure codes", () => {
    expect([...PHOTO_STATES]).toEqual([
      "uploading",
      "processing",
      "ready",
      "failed",
    ]);
    expect([...PHOTO_FAILURE_REASONS]).toEqual([
      "not_an_image",
      "preview_failed",
      "original_missing",
      "artwork_missing",
    ]);
  });

  it.each([
    ["state", { state: "done" }],
    ["reason", { failureReason: "free text" }],
    ["type", { type: "booking" }],
    ["size", { sizeBytes: -1 }],
    ["file name", { fileName: "  " }],
    ["time", { uploadedAt: "yesterday" }],
  ])("F-17 AC-008 rejects a bad %s", (_name, change) => {
    expect(validatePhotoDocument({ ...photo, ...change }).ok).toBe(false);
  });

  it("F-17 AC-008 rejects a record with a missing field", () => {
    const rest: Record<string, unknown> = { ...photo };
    delete rest["bookingId"];
    expect(validatePhotoDocument(rest).ok).toBe(false);
  });

  it.each([
    ["a.jpg", "image/jpeg", true],
    ["A.JPEG", "image/jpeg", true],
    ["a.png", "image/png", true],
    ["a.webp", "image/webp", true],
    ["a.heic", "image/heic", false],
    ["a.heic", "", false],
    ["a.heif", "image/heif", false],
    ["a.gif", "image/gif", false],
    ["a.txt", "text/plain", false],
    ["a.jpg", "text/plain", false],
    ["a.cr2", "image/x-canon-cr2", false],
    ["jpg", "image/jpeg", false],
    ["a.constructor", "", false],
    ["a.__proto__", "", false],
    ["a.", "", false],
  ])("F-17 AC-009 file %s of type %s accepted: %s", (name, type, ok) => {
    expect(isAcceptedPhotoFile(name, type)).toBe(ok);
  });

  it("F-17 AC-008 derives blob names from the ids only", () => {
    expect(originalBlobName("b-1", "p-1")).toBe("b-1/p-1");
    expect(previewBlobName("b-1", "p-1")).toBe("b-1/p-1.jpg");
    expect(() => originalBlobName("../x", "p-1")).toThrow();
    expect(() => previewBlobName("b-1", "a/b")).toThrow();
  });

  it("F-17 AC-030 counts the photos per state", () => {
    const states = ["ready", "ready", "failed", "uploading"] as const;
    expect(photoCounts(states.map((state) => ({ state })))).toEqual({
      uploading: 1,
      processing: 0,
      ready: 2,
      failed: 1,
      total: 4,
    });
    expect(photoCounts([]).total).toBe(0);
  });
});
