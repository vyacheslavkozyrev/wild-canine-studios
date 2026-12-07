import { describe, expect, it } from "vitest";
import {
  adminPhotoImageUrl,
  photoImageSize,
  photoImageUrl,
} from "../site/photo-image";

describe("F-10 photo image helper", () => {
  it("F-10 AC-035 builds the route address with the size and the version", () => {
    expect(photoImageUrl({ id: "p1", imageVersion: "3" }, "thumb")).toBe(
      "/api/portfolio/images/p1/thumb?v=3",
    );
  });

  it.each([
    [
      { width: 4000, height: 3000 },
      { width: 600, height: 450 },
    ],
    [
      { width: 3000, height: 4000 },
      { width: 450, height: 600 },
    ],
    [
      { width: 400, height: 300 },
      { width: 400, height: 300 },
    ],
  ])("F-10 AC-035 sizes the thumbnail of %j as %j", (photo, expected) => {
    expect(photoImageSize(photo, "thumb")).toEqual(expected);
  });

  it("F-10 AC-035 keeps the document size for the web size", () => {
    expect(photoImageSize({ width: 2000, height: 1500 }, "web")).toEqual({
      width: 2000,
      height: 1500,
    });
  });
});

describe("F-10 admin photo image helper", () => {
  it("F-10 AC-018 builds the admin route address with the size and the version", () => {
    expect(adminPhotoImageUrl({ id: "p 1", imageVersion: "3" }, "thumb")).toBe(
      "/api/admin/portfolio/p%201/image/thumb?v=3",
    );
  });
});
