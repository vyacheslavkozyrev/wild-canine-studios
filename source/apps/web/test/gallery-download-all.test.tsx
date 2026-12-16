import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
} from "@testing-library/react";
import type { GalleryPageView } from "@wcs/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ZIP_REFRESH_LIMIT,
  ZIP_REFRESH_MS,
  formatSize,
} from "../components/gallery/download-all";
import { GalleryNotice } from "../components/gallery/gallery-notice";
import { GalleryView } from "../components/gallery/gallery-view";
import { renderInLocale } from "./intl-helpers";

// The Download all card and the closed state (F-20 screens 01, 02, 03, 05 and 06).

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
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const photos = [1, 2].map((n) => ({
  id: `p${n}`,
  previewUrl: `https://blob.example/secret-${n}?sig=x`,
  width: 1200,
  height: 800,
  selected: false,
}));

type Delivery = Partial<GalleryPageView["delivery"]> & {
  zipState: GalleryPageView["delivery"]["zipState"];
};

function viewOf(delivery: Delivery = { zipState: "none" }): GalleryPageView {
  return {
    firstName: "Sam",
    petName: "Biscuit",
    serviceName: "Standard session",
    photoCount: 2,
    language: "en",
    closesAt: "2027-03-04T05:59:00.000Z",
    closesOn: "ignored",
    photos,
    total: 2,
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
    delivery: {
      delivered: true,
      deliveredPhotoIds: ["p1", "p2"],
      deliveredCount: 2,
      ...delivery,
    },
    page: { offset: 0, limit: 12 },
  } as GalleryPageView;
}

function show(delivery?: Delivery, locale = "en") {
  return renderInLocale(
    locale,
    <GalleryView
      view={viewOf(delivery)}
      token="tok-1"
      advice="Back up."
      pageNumber={1}
    />,
  );
}

describe("F-20 Download all", () => {
  it("F-20 AC-020 a ready zip shows the size and the 15-minute note, and goes to the link", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ url: "https://blob.example/zip?sig=1" }),
    });
    show({ zipState: "ready", zipSizeBytes: 412_000_000 });
    expect(screen.getByText(/2 photos at full size/)).toBeTruthy();
    expect(screen.getByText(/The link lasts 15 minutes/)).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Download all (.zip, 412 MB)" }),
    );
    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith("https://blob.example/zip?sig=1"),
    );
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "/api/gallery/tok-1/download-zip",
    );
  });

  it("F-20 AC-020 a failed link request says so and keeps the button", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500 });
    show({ zipState: "ready", zipSizeBytes: 5_000_000 });
    fireEvent.click(screen.getByRole("button", { name: /^Download all/ }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Download all/ })).toBeTruthy();
  });

  it("F-20 AC-020 a refusal because the gallery changed reloads the page state", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 410 });
    show({ zipState: "ready", zipSizeBytes: 5_000_000 });
    fireEvent.click(screen.getByRole("button", { name: /^Download all/ }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it("F-20 AC-019 a zip being prepared shows the pill, a Refresh button and no Download all button", () => {
    show({ zipState: "preparing" });
    expect(screen.getByText("Preparing")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Download all/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(
      screen.getAllByRole("button", { name: /^Download photo/ }),
    ).toHaveLength(2);
  });

  it("F-20 AC-019 the self-refresh runs every 5 seconds and stops at the cap", () => {
    vi.useFakeTimers();
    show({ zipState: "preparing" });
    act(() => {
      vi.advanceTimersByTime(ZIP_REFRESH_MS * 2);
    });
    expect(refresh).toHaveBeenCalledTimes(2);
    act(() => {
      vi.advanceTimersByTime(ZIP_REFRESH_MS * (ZIP_REFRESH_LIMIT + 10));
    });
    expect(refresh).toHaveBeenCalledTimes(ZIP_REFRESH_LIMIT);
  });

  it("F-20 AC-019 the self-refresh timer is cleared when the page unmounts", () => {
    vi.useFakeTimers();
    const { unmount } = show({ zipState: "preparing" });
    unmount();
    act(() => {
      vi.advanceTimersByTime(ZIP_REFRESH_MS * 3);
    });
    expect(refresh).not.toHaveBeenCalled();
  });

  it("F-20 AC-022 a failed zip says so in plain words with the studio contact and no button", () => {
    show({ zipState: "failed", zipReason: "storage_error" });
    expect(screen.getByText("Zip unavailable")).toBeTruthy();
    expect(screen.getByText(/hello@wildcaninestudios\.com/)).toBeTruthy();
    expect(screen.queryByText(/storage_error/)).toBeNull();
    expect(screen.queryByRole("button", { name: /^Download all/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Refresh" })).toBeNull();
  });

  it("F-20 AC-019 AC-012 a zip not started shows a plain notice and no button", () => {
    show({ zipState: "none" });
    expect(screen.getByText("Download all")).toBeTruthy();
    expect(screen.getByText(/has not been prepared yet/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Download all/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Refresh" })).toBeNull();
  });

  it("F-20 AC-019 the Spanish notice for a zip not started uses usted", () => {
    show({ zipState: "none" }, "es");
    expect(screen.getByText(/Escríbanos/)).toBeTruthy();
  });

  it("F-20 AC-037 the Spanish card uses usted", () => {
    show({ zipState: "ready", zipSizeBytes: 412_000_000 }, "es");
    expect(
      screen.getByRole("button", { name: "Descargar todo (.zip, 412 MB)" }),
    ).toBeTruthy();
    expect(screen.getByText(/vuelva a pulsar/)).toBeTruthy();
  });

  it("F-20 AC-009 AC-041 a missing photo's banner sits above Download all", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 404 });
    show({ zipState: "ready", zipSizeBytes: 5_000_000 });
    fireEvent.click(
      screen.getByRole("button", { name: "Download photo 1 of 2" }),
    );
    const banner = await screen.findByText(/This photo is not available/);
    const card = screen.getByText("Download all");
    expect(
      banner.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("F-20 formats sizes in megabytes and gigabytes", () => {
    expect(formatSize(412_000_000, "en")).toBe("412 MB");
    expect(formatSize(10, "en")).toBe("1 MB");
    expect(formatSize(1_240_000_000, "en")).toBe("1.2 GB");
  });
});

describe("F-20 the closed gallery", () => {
  it("F-20 AC-007 AC-008 says downloads have ended and how to ask for restoring, with no button", () => {
    renderInLocale(
      "en",
      <GalleryNotice
        kind="closed"
        closesAt="2027-03-04T05:59:00.000Z"
        email="hello@wildcaninestudios.com"
      />,
    );
    expect(screen.getByText(/Your gallery closed on Mar 3, 2027/)).toBeTruthy();
    expect(screen.getByText(/Downloads have ended/)).toBeTruthy();
    expect(screen.getByText(/ask about restoring/)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("F-20 AC-007 the Spanish closed notice says downloads have ended", () => {
    renderInLocale(
      "es",
      <GalleryNotice kind="closed" closesAt="2027-03-04T05:59:00.000Z" />,
    );
    expect(screen.getByText(/Las descargas han terminado/)).toBeTruthy();
  });
});
