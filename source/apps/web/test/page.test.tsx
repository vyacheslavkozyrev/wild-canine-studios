import { cleanup, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import HomePage from "../app/[locale]/page";
import nextConfig from "../next.config";
import { renderInLocale } from "./intl-helpers";

vi.mock(
  "next-intl/server",
  async () => (await import("./intl-helpers")).intlServer,
);

afterEach(cleanup);

async function renderHome() {
  const page = await HomePage({ params: Promise.resolve({ locale: "en" }) });
  renderInLocale("en", page);
}

describe("@wcs/web home page", () => {
  it("F-01 AC-016 renders the placeholder page with the studio name", async () => {
    await renderHome();
    expect(
      screen.getByRole("heading", { level: 1, name: "Wild Canine Studios" }),
    ).toBeTruthy();
  });

  it("F-01 AC-018 says the site is coming soon", async () => {
    await renderHome();
    expect(screen.getByText(/coming soon/i)).toBeTruthy();
  });

  it("F-01 AC-018 builds standalone output with image optimisation off", () => {
    expect(nextConfig.output).toBe("standalone");
    expect(nextConfig.images?.unoptimized).toBe(true);
  });
});
