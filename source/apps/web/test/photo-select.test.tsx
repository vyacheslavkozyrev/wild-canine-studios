import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import type { GalleryPageView } from "@wcs/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GalleryView } from "../components/gallery/gallery-view";
import { renderInLocale } from "./intl-helpers";

// The selection grid (F-19 screens 01, 13 and 14).

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => undefined }),
}));
vi.mock("../i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function photosOf(count: number, chosen: readonly string[]) {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    previewUrl: "https://blob.example/x",
    width: 1200,
    height: 800,
    selected: chosen.includes(`p${i + 1}`),
  }));
}

function viewOf(count: number, chosen: readonly string[]): GalleryPageView {
  return {
    firstName: "Sam",
    petName: "Biscuit",
    serviceName: "Standard session",
    photoCount: 2,
    language: "en",
    closesAt: "2027-03-04T05:59:00.000Z",
    closesOn: "x",
    photos: photosOf(count, chosen),
    total: count,
    selection: {
      chosenPhotoIds: chosen,
      selectedCount: chosen.length,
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
  };
}

function show(locale: string, count: number, chosen: readonly string[]) {
  renderInLocale(
    locale,
    <GalleryView
      view={viewOf(count, chosen)}
      token="tok-1"
      advice=""
      pageNumber={1}
    />,
  );
}

const selectControls = () =>
  screen.getAllByRole("button", { name: /^Select photo/ });

describe("F-19 the selection grid", () => {
  it("F-19 AC-001 AC-047 shows a named select control per photo and the counter", () => {
    show("en", 3, ["p1"]);
    const controls = screen.getAllByRole("button", { name: /^Select photo/ });
    expect(controls).toHaveLength(3);
    expect(controls[0]?.getAttribute("aria-pressed")).toBe("true");
    expect(controls[1]?.getAttribute("aria-pressed")).toBe("false");
    expect(document.body.textContent).toContain("1 selected · 2 included");
    expect(document.body.textContent).toContain(
      "Each photo above 2 costs $10.",
    );
  });

  it("F-19 AC-002 saves each tick through the selection route and updates the counter", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    show("en", 3, []);
    fireEvent.click(selectControls()[1] as HTMLElement);
    expect(document.body.textContent).toContain("1 selected · 2 included");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("/api/gallery/tok-1/selection");
    expect(init.method).toBe("PUT");
    expect(JSON.parse(String(init.body))).toEqual({
      photoId: "p2",
      selected: true,
    });
  });

  it("F-19 AC-002 undoes the tick and says so when the save fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}", { status: 409 })),
    );
    show("en", 3, []);
    fireEvent.click(selectControls()[0] as HTMLElement);
    await waitFor(() => screen.getByRole("alert"));
    expect(document.body.textContent).toContain("0 selected · 2 included");
    expect(
      screen
        .getAllByRole("button", { name: /^Select photo/ })[0]
        ?.getAttribute("aria-pressed"),
    ).toBe("false");
  });

  it("F-19 AC-006 AC-008 counts the extras above the included count", () => {
    show("en", 3, ["p1", "p2", "p3"]);
    expect(document.body.textContent).toContain(
      "3 selected · 2 included · 1 extra photo ·",
    );
  });

  it("F-19 AC-012 tells the client to choose all photos when the gallery holds fewer than included", () => {
    show("en", 1, []);
    expect(document.body.textContent).toContain(
      "This gallery has 1 photo, fewer than the 2 your service includes. Choose all 1 to pay",
    );
  });

  it("F-19 AC-045 shows the Spanish texts", () => {
    show("es", 3, ["p1"]);
    expect(document.body.textContent).toContain("1 elegidas · 2 incluidas");
    expect(
      screen.getAllByRole("button", { name: /^Elegir la foto/ }),
    ).toHaveLength(3);
  });
});
