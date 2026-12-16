import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import type { GalleryPageView } from "@wcs/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GalleryView, closeDate } from "../components/gallery/gallery-view";
import { messageAt, renderInLocale } from "./intl-helpers";

// The unlocked gallery and the viewer (F-18 screens 13, 14 and 15; AC-026 to AC-032, AC-034).

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => undefined }),
}));
vi.mock("../i18n/navigation", () => ({
  Link: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

afterEach(cleanup);

const photos = Array.from({ length: 3 }, (_, i) => ({
  id: `p${i + 1}`,
  previewUrl: `https://blob.example/secret-${i + 1}?sig=x`,
  width: 1200,
  height: 800,
  selected: false,
}));

function viewOf(over: Partial<GalleryPageView> = {}): GalleryPageView {
  return {
    firstName: "Sam",
    petName: "Biscuit",
    serviceName: "Standard session",
    photoCount: 25,
    language: "en",
    closesAt: "2027-03-04T05:59:00.000Z",
    closesOn: "ignored",
    photos,
    total: 3,
    selection: {
      chosenPhotoIds: [],
      selectedCount: 0,
      includedCount: 25,
      extraCount: 0,
      extraPhotoCents: 1000,
      missing: 25,
      lines: [],
      totals: {
        serviceCents: 0,
        referralDiscountCents: 0,
        depositCreditedCents: 0,
        extrasCents: 0,
        balanceCents: 0,
      },
      payable: "pay",
      balanceCents: 0,
      orderStatus: "selecting",
      sessionVoid: false,
    },
    delivery: {
      delivered: false,
      deliveredPhotoIds: [],
      deliveredCount: 0,
      zipState: "none",
    },
    page: { offset: 0, limit: 12 },
    ...over,
  };
}

function show(
  locale: string,
  over: Partial<GalleryPageView> = {},
  pageNumber = 1,
) {
  return renderInLocale(
    locale,
    <GalleryView
      view={viewOf(over)}
      token="tok-1"
      advice={locale === "en" ? "Back up your photos." : "Guarde sus fotos."}
      pageNumber={pageNumber}
    />,
  );
}
const text = (locale: string, key: string) =>
  String(messageAt(locale, `Gallery.view.${key}`));

describe("F-18 the gallery view", () => {
  it.each(["en", "es"] as const)(
    "F-18 AC-026 AC-027 AC-028 %s shows the facts, the advice and the rules link",
    (locale) => {
      show(locale);
      expect(screen.getByRole("heading", { level: 1 }).textContent).toContain(
        "Sam",
      );
      expect(screen.getByText(/Biscuit · Standard session/)).toBeTruthy();
      expect(document.body.textContent).toContain("25");
      expect(
        screen.getByText(
          locale === "en" ? "Back up your photos." : "Guarde sus fotos.",
        ),
      ).toBeTruthy();
      expect(
        screen
          .getByRole("link", { name: text(locale, "rules") })
          .getAttribute("href"),
      ).toBe("/policies/gallery");
    },
  );

  it("F-18 AC-027 formats the close date in the page language and in Chicago time", () => {
    expect(closeDate("2027-03-04T05:59:00.000Z", "en")).toBe("Mar 3, 2027");
    expect(closeDate("2027-03-04T05:59:00.000Z", "es")).toBe("3 mar 2027");
    show("es");
    expect(document.body.textContent).toContain("3 mar 2027");
  });

  it("F-18 AC-029 AC-030 the grid uses the cookie-checked route, fixed boxes, lazy images and descriptions", () => {
    show("en");
    const grid = screen.getByRole("list", { name: text("en", "gridLabel") });
    const images = within(grid).getAllByRole("img");
    expect(images).toHaveLength(3);
    expect(images[0]?.getAttribute("src")).toBe(
      "/gallery/tok-1/photos/p1/preview",
    );
    expect(images[0]?.getAttribute("loading")).toBe("lazy");
    expect(images[0]?.getAttribute("width")).toBe("1200");
    expect(images[0]?.getAttribute("height")).toBe("800");
    expect(images[1]?.getAttribute("alt")).toBe("Photo 2 of 3");
    expect(document.body.innerHTML).not.toContain("blob.example");
  });

  it("F-18 AC-030 the Spanish page uses the Spanish route and descriptions", () => {
    show("es");
    const image = screen.getAllByRole("img")[0];
    expect(image?.getAttribute("src")).toBe(
      "/es/gallery/tok-1/photos/p1/preview",
    );
    expect(image?.getAttribute("alt")).toBe("Foto 1 de 3");
  });

  it("F-18 AC-029 offers Show more photos while photos are left, as the next page", () => {
    show("en", { total: 25 }, 1);
    expect(document.body.textContent).toContain("Showing 3 of 25");
    expect(
      screen
        .getByRole("link", { name: "Show more photos" })
        .getAttribute("href"),
    ).toBe("?page=2");
  });

  it("F-18 AC-029 offers no more button once every photo is shown", () => {
    show("en");
    expect(screen.queryByRole("link", { name: "Show more photos" })).toBeNull();
  });

  it("F-18 AC-026 has no download link (choosing arrives with F-19)", () => {
    show("en");
    expect(document.querySelector("a[download]")).toBeNull();
  });

  it("F-18 AC-026 says so when no photo is ready", () => {
    show("en", { photos: [], total: 0 });
    expect(screen.getByText(text("en", "empty"))).toBeTruthy();
  });
});

describe("F-18 the photo viewer", () => {
  function open(index: number) {
    show("en");
    const buttons = screen.getAllByRole("button", { name: /^Photo/ });
    const opener = buttons[index] as HTMLButtonElement;
    opener.focus();
    fireEvent.click(opener);
    return opener;
  }

  it("F-18 AC-031 opens a named dialog with Previous, Next and Close and no download", () => {
    open(1);
    const dialog = screen.getByRole("dialog", { name: "Photo 2 of 3" });
    expect(
      within(dialog).getByRole("button", { name: "Previous" }),
    ).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Next" })).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Close" })).toBeTruthy();
    expect(within(dialog).queryByRole("link")).toBeNull();
    expect(document.activeElement).toBe(
      within(dialog).getByRole("button", { name: "Close" }),
    );
  });

  it("F-18 AC-031 steps with Next and Previous and stops at the ends", () => {
    open(0);
    const dialog = screen.getByRole("dialog");
    const previous = within(dialog).getByRole("button", { name: "Previous" });
    expect((previous as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(dialog).getByRole("button", { name: "Next" }));
    expect(screen.getByRole("dialog", { name: "Photo 2 of 3" })).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Next" }));
    expect(
      (
        within(screen.getByRole("dialog")).getByRole("button", {
          name: "Next",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(screen.getByRole("dialog", { name: "Photo 3 of 3" })).toBeTruthy();
  });

  it("F-18 AC-032 Escape closes the viewer and returns the focus to the photo", () => {
    const opener = open(2);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("F-18 AC-032 Close returns the focus too, and Tab stays inside the dialog", () => {
    const opener = open(0);
    const dialog = screen.getByRole("dialog");
    const close = within(dialog).getByRole("button", { name: "Close" });
    const next = within(dialog).getByRole("button", { name: "Next" });
    next.focus();
    fireEvent.keyDown(dialog, { key: "Tab" });
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(dialog, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(next);
    fireEvent.click(close);
    expect(document.activeElement).toBe(opener);
  });

  it("F-18 AC-031 the viewer shows the cookie-checked preview, never the blob link", () => {
    open(0);
    const image = within(screen.getByRole("dialog")).getByRole("img");
    expect(image.getAttribute("src")).toBe("/gallery/tok-1/photos/p1/preview");
  });
});
