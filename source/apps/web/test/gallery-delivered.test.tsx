import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import type { GalleryPageView } from "@wcs/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GalleryView } from "../components/gallery/gallery-view";
import { messageAt, renderInLocale } from "./intl-helpers";

// The delivered gallery (F-20 screens 01, 04 and 07).

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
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

const assign = vi.fn();
const fetchMock = vi.fn();
beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  Object.defineProperty(window, "location", {
    value: { assign },
    configurable: true,
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const photos = Array.from({ length: 3 }, (_, i) => ({
  id: `p${i + 1}`,
  previewUrl: `https://blob.example/secret-${i + 1}?sig=x`,
  width: 1200,
  height: 800,
  selected: false,
}));

function viewOf(delivered = true): GalleryPageView {
  return {
    firstName: "Sam",
    petName: "Biscuit",
    serviceName: "Standard session",
    photoCount: 2,
    language: "en",
    closesAt: "2027-03-04T05:59:00.000Z",
    closesOn: "ignored",
    photos,
    total: 3,
    selection: {
      chosenPhotoIds: ["p1", "p2"],
      selectedCount: 2,
      includedCount: 2,
      extraCount: 0,
      extraPhotoCents: 1000,
      missing: 0,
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
      orderStatus: "paid",
      sessionVoid: false,
    },
    delivery: delivered
      ? {
          delivered: true,
          deliveredPhotoIds: ["p1", "p2"],
          deliveredCount: 2,
          zipState: "none",
        }
      : {
          delivered: false,
          deliveredPhotoIds: [],
          deliveredCount: 0,
          zipState: "none",
        },
    page: { offset: 0, limit: 12 },
  } as GalleryPageView;
}

function show(locale = "en", delivered = true) {
  return renderInLocale(
    locale,
    <GalleryView
      view={viewOf(delivered)}
      token="tok-1"
      advice="Back up your photos."
      pageNumber={1}
    />,
  );
}
const text = (locale: string, key: string) =>
  String(messageAt(locale, `Gallery.view.delivered.${key}`));

describe("F-20 the delivered grid", () => {
  it("F-20 AC-001 AC-040 a Download button on each delivered photo, none on a photo not included", () => {
    show();
    expect(
      screen.getAllByRole("button", { name: /^Download photo/ }),
    ).toHaveLength(2);
    expect(
      screen.getByRole("button", { name: "Download photo 1 of 3" }),
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Download photo 3 of 3" }),
    ).toBeNull();
    expect(screen.getByText("Not included")).toBeTruthy();
  });

  it("F-20 AC-037 AC-038 shows the banner, the close date, the advice, the rules link and the preview note", () => {
    show();
    expect(screen.getByText(text("en", "banner"))).toBeTruthy();
    expect(screen.getByText(/This gallery closes on Mar 3, 2027/)).toBeTruthy();
    expect(screen.getByText("Back up your photos.")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Read the gallery rules" }),
    ).toBeTruthy();
    expect(screen.getByText(text("en", "previews"))).toBeTruthy();
  });

  it("F-20 AC-039 shows no selection control and no Pay button once delivered", () => {
    show();
    expect(document.querySelector("[aria-pressed]")).toBeNull();
    expect(
      screen.queryByText(/Pay balance|Pay \$|Confirm selection/),
    ).toBeNull();
  });

  it("F-20 AC-003 holds no original or SAS link in the page", () => {
    show();
    expect(document.body.innerHTML).not.toContain("blob.example");
    expect(document.body.innerHTML).not.toContain("sig=");
  });

  it("F-20 AC-003 creates the link on press and goes to it", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ url: "https://blob.example/p1?sas" }),
    });
    show();
    fireEvent.click(
      screen.getByRole("button", { name: "Download photo 1 of 3" }),
    );
    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith("https://blob.example/p1?sas"),
    );
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/gallery/tok-1/download");
    expect(init.body).toBe(JSON.stringify({ photoId: "p1" }));
  });

  it("F-20 AC-009 a missing original shows the banner and the page stays usable", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 404,
      json: async () => ({}),
    });
    show();
    fireEvent.click(
      screen.getByRole("button", { name: "Download photo 1 of 3" }),
    );
    expect((await screen.findByRole("alert")).textContent).toBe(
      text("en", "missing"),
    );
    expect(
      (
        screen.getByRole("button", {
          name: "Download photo 2 of 3",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
    expect(assign).not.toHaveBeenCalled();
  });

  it.each([403, 409, 410])(
    "F-20 AC-041 status %i refreshes the page state",
    async (status) => {
      fetchMock.mockResolvedValue({
        ok: false,
        status,
        json: async () => ({}),
      });
      show();
      fireEvent.click(
        screen.getByRole("button", { name: "Download photo 1 of 3" }),
      );
      await waitFor(() => expect(refresh).toHaveBeenCalled());
    },
  );

  it("F-20 AC-041 an unavailable answer or a network failure shows the retry banner", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 503,
      json: async () => ({}),
    });
    show();
    fireEvent.click(
      screen.getByRole("button", { name: "Download photo 1 of 3" }),
    );
    expect((await screen.findByRole("alert")).textContent).toBe(
      text("en", "failed"),
    );
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    fireEvent.click(
      screen.getByRole("button", { name: "Download photo 2 of 3" }),
    );
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toBe(text("en", "failed")),
    );
  });

  it("F-20 AC-041 AC-042 Spanish texts come from es.json", () => {
    show("es");
    expect(
      screen.getAllByRole("button", { name: /^Descargar la foto/ }),
    ).toHaveLength(2);
    expect(screen.getByText("No incluida")).toBeTruthy();
    expect(screen.getByText(text("es", "banner"))).toBeTruthy();
  });

  it("F-20 AC-039 an undelivered paid gallery keeps the F-19 page", () => {
    show("en", false);
    expect(
      screen.queryByRole("button", { name: /^Download photo/ }),
    ).toBeNull();
  });
});
