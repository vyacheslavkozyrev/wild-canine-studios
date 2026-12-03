import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import HomePage from "../app/page";
import nextConfig from "../next.config";

afterEach(cleanup);

describe("@wcs/web home page", () => {
  it("F-01 AC-016 renders the placeholder page with the studio name", () => {
    render(<HomePage />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Wild Canine Studios" }),
    ).toBeTruthy();
  });

  it("F-01 AC-018 says the site is coming soon", () => {
    render(<HomePage />);
    expect(screen.getByText(/coming soon/i)).toBeTruthy();
  });

  it("F-01 AC-018 builds standalone output with image optimisation off", () => {
    expect(nextConfig.output).toBe("standalone");
    expect(nextConfig.images?.unoptimized).toBe(true);
  });
});
