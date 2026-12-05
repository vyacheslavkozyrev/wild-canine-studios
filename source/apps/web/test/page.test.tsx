import { cleanup, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import HomePage, { generateMetadata } from "../app/[locale]/page";
import nextConfig from "../next.config";
import { renderInLocale } from "./intl-helpers";

vi.mock(
  "next-intl/server",
  async () => (await import("./intl-helpers")).intlServer,
);

afterEach(cleanup);

describe("@wcs/web smoke test", () => {
  // The placeholder home page of F-01 is now the F-06 home page; the smoke
  // test still renders it and finds the studio name, in its document title.
  it("F-01 AC-016 renders the home page and its title names the studio", async () => {
    const params = Promise.resolve({ locale: "en" });
    renderInLocale("en", await HomePage({ params }));
    expect(screen.getByRole("heading", { level: 1 })).toBeTruthy();
    const metadata = await generateMetadata({ params });
    expect(String(metadata.title)).toContain("Wild Canine Studios");
  });
});

describe("@wcs/web build", () => {
  it("F-01 AC-018 builds standalone output with image optimisation off", () => {
    expect(nextConfig.output).toBe("standalone");
    expect(nextConfig.images?.unoptimized).toBe(true);
  });
});
