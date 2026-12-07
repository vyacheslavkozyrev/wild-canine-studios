import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import type { PortfolioPhotoDocument } from "@wcs/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import PortfolioPage from "../app/[locale]/portfolio/page";
import {
  launchPhotos,
  setCatalogContent,
  setLaunchContent,
} from "./content-helpers";
import { messageAt, renderInLocale } from "./intl-helpers";

vi.mock(
  "next-intl/server",
  async () => (await import("./intl-helpers")).intlServer,
);

afterEach(async () => {
  cleanup();
  document.body.style.overflow = "";
  await setLaunchContent();
});

type Locale = "en" | "es";
const base = launchPhotos[0] as PortfolioPhotoDocument;
const photos = ["a", "b", "c"].map((id): PortfolioPhotoDocument => ({
  ...base,
  id,
  filters: ["dogs"],
  published: true,
  description: { en: `${id} described`, es: `${id} descrita` },
  caption:
    id === "b" ? { en: "", es: "" } : { en: `${id} caption`, es: `${id} pie` },
}));

async function open(locale: Locale = "en", chosen = 0) {
  await setCatalogContent({ photos });
  const view = renderInLocale(
    locale,
    await PortfolioPage({
      params: Promise.resolve({ locale }),
      searchParams: Promise.resolve({}),
    }),
  );
  const link = view.container.querySelectorAll("ul a")[chosen] as HTMLElement;
  fireEvent.click(link);
  return { link, ...view };
}

const label = (locale: Locale, key: string) =>
  String(messageAt(locale, `Portfolio.${key}`));

describe("F-10 the larger view", () => {
  it.each([
    ["en", 1, "b described", "2 of 3"],
    ["es", 0, "a pie", "1 de 3"],
  ] as const)(
    "F-10 AC-015 in %s opens a labelled modal dialog with the chosen photo, position and buttons",
    async (locale, chosen, name, position) => {
      await open(locale, chosen);
      const dialog = screen.getByRole("dialog", { name });
      expect(dialog.getAttribute("aria-modal")).toBe("true");
      const view = within(dialog);
      expect(view.getByText(position)).toBeTruthy();
      expect(view.getByRole("img").getAttribute("src")).toContain(
        encodeURIComponent(`${photos[chosen]?.id}`),
      );
      expect(
        view.getByRole("button", { name: label(locale, "viewClose") }),
      ).toBeTruthy();
      expect(document.activeElement).toBe(
        view.getByRole("button", { name: label(locale, "viewClose") }),
      );
    },
  );

  it("F-10 AC-015 shows the caption when there is one and none when empty", async () => {
    await open("en", 0);
    expect(screen.getByText("a caption")).toBeTruthy();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "ArrowRight" });
    expect(screen.queryByText("b caption")).toBeNull();
    expect(screen.getByRole("dialog", { name: "b described" })).toBeTruthy();
  });

  it("F-10 AC-015 leaves a modified click to the browser", async () => {
    await setCatalogContent({ photos });
    const { container } = renderInLocale(
      "en",
      await PortfolioPage({
        params: Promise.resolve({ locale: "en" }),
        searchParams: Promise.resolve({}),
      }),
    );
    fireEvent.click(container.querySelectorAll("ul a")[0] as HTMLElement, {
      ctrlKey: true,
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("F-10 AC-015 Space on a photo link opens the dialog", async () => {
    await setCatalogContent({ photos });
    const { container } = renderInLocale(
      "en",
      await PortfolioPage({
        params: Promise.resolve({ locale: "en" }),
        searchParams: Promise.resolve({}),
      }),
    );
    fireEvent.keyDown(container.querySelectorAll("ul a")[2] as HTMLElement, {
      key: " ",
    });
    expect(screen.getByText("3 of 3")).toBeTruthy();
  });

  it("F-10 AC-015 returns focus to the photo and keeps Tab inside", async () => {
    const { link } = await open("en", 1);
    link.focus();
    const dialog = screen.getByRole("dialog");
    const buttons = within(dialog).getAllByRole("button");
    const first = buttons[0] as HTMLElement;
    const last = buttons[buttons.length - 1] as HTMLElement;
    last.focus();
    fireEvent.keyDown(last, { key: "Tab" });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(first, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(link);
  });

  it("F-10 AC-016 Escape closes, arrows and buttons move, the ends lack a button, the page does not scroll", async () => {
    const { link } = await open("en", 0);
    expect(document.body.style.overflow).toBe("hidden");
    const dialog = () => screen.getByRole("dialog");
    expect(screen.queryByRole("button", { name: "Previous" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("2 of 3")).toBeTruthy();
    fireEvent.keyDown(dialog(), { key: "ArrowRight" });
    expect(screen.getByText("3 of 3")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Next" })).toBeNull();
    fireEvent.keyDown(dialog(), { key: "ArrowRight" });
    expect(screen.getByText("3 of 3")).toBeTruthy();
    fireEvent.keyDown(dialog(), { key: "ArrowLeft" });
    expect(screen.getByText("2 of 3")).toBeTruthy();
    fireEvent.keyDown(dialog(), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.body.style.overflow).toBe("");
    expect(document.activeElement).toBe(link);
  });
});
