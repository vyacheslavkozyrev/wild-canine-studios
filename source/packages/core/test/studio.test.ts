import { describe, expect, it } from "vitest";
import { STUDIO } from "../src/index";

describe("F-06 studio settings", () => {
  it("F-06 AC-019 holds the studio name, email, owner and site address", () => {
    expect(STUDIO.name).toBe("Wild Canine Studios");
    expect(STUDIO.email).toBe("info@wildcaninestudios.com");
    expect(STUDIO.ownerFirstName).toBe("Timofey");
    expect(STUDIO.siteUrl).toBe("https://wildcaninestudios.com");
  });

  it("F-06 AC-019 leaves the phone and Instagram handle empty at launch", () => {
    expect(STUDIO.phone).toBe("");
    expect(STUDIO.instagramHandle).toBe("");
  });

  it("F-06 AC-019 has exactly these fields and no street address or ZIP", () => {
    expect(Object.keys(STUDIO).sort()).toEqual([
      "email",
      "instagramHandle",
      "name",
      "ownerFirstName",
      "phone",
      "siteUrl",
    ]);
    expect(Object.values(STUDIO).join(" ")).not.toMatch(/\b\d{5}\b/);
  });

  it("F-06 AC-019 site address is absolute https with no trailing slash", () => {
    expect(STUDIO.siteUrl).toMatch(/^https:\/\/[^/]+$/);
  });
});
