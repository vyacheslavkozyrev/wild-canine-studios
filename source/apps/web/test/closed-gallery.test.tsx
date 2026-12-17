import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import type { RestoringOffer } from "@wcs/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ClosedGallery } from "../components/gallery/closed-gallery";
import { feeText, loadClosedText } from "../components/gallery/gallery-text";
import { messageAt, messagesFor, renderInLocale } from "./intl-helpers";

// The closed gallery's page (F-21 screens 01, 02, 03, 05 and 13).

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("../i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("../site/content", () => ({
  ContentReadError: class extends Error {},
  pageText: () =>
    Promise.resolve({
      body: {
        en: "# Your gallery\n\nBack up twice.\n\n## Closed gallery\n\nRestore for {fee}.\n\n- Reopens for {days} days.\n- Stored until {date}.",
        es: "# Su galería\n\nRespalde dos veces.\n\n## Galería cerrada\n\nRestaure por {fee}.\n\n- Se reabre {days} días.\n- Hasta el {date}.",
      },
    }),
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

const stored: RestoringOffer = {
  photosStored: true,
  feeCents: 2000,
  reopenDays: 14,
  storedUntilOn: "Dec 14, 2027",
  canPay: true,
};
const label = (locale: string, key: string) =>
  String(messageAt(locale, `Gallery.closed.${key}`));
const closesAt = "2027-02-13T05:59:00.000Z";
const text = {
  offer: "Restore for $20.\n\n- Reopens for 14 days.",
  advice: "Back up twice.",
};

function show(
  restoring: RestoringOffer,
  locale = "en",
  extra: { email?: string } = {},
) {
  return renderInLocale(
    locale,
    <ClosedGallery
      token="tok-1"
      closesAt={closesAt}
      restoring={restoring}
      text={text}
      {...extra}
    />,
  );
}

describe("F-21 the closed page", () => {
  it("F-21 AC-009 shows the close date, the fee, the days, the advice and the Restore button, and no photo", () => {
    show(stored);
    expect(
      screen.getByText("This gallery closed on Feb 12, 2027."),
    ).toBeTruthy();
    expect(screen.getByText("Restore for $20.")).toBeTruthy();
    expect(screen.getByText("Reopens for 14 days.")).toBeTruthy();
    expect(screen.getByText("Back up twice.")).toBeTruthy();
    const button = screen.getByRole("button", {
      name: "Restore the gallery · $20",
    });
    expect((button as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryAllByRole("img")).toHaveLength(0);
    expect(document.querySelector("a[href*='download']")).toBeNull();
  });

  it("F-21 AC-010 photos deleted: no fee and no Restore button, the contact is given", () => {
    show({ photosStored: false }, "en", { email: "studio@example.com" });
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: label("en", "deleted.title"),
      }),
    ).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
    expect(document.body.textContent).not.toMatch(/\$/);
    expect(
      screen
        .getByRole("link", { name: label("en", "write") })
        .getAttribute("href"),
    ).toBe("mailto:studio@example.com");
  });

  it("F-21 AC-015 payments not set up: the button is disabled with its reason and no request is made", () => {
    show({ ...stored, canPay: false });
    const button = screen.getByRole("button", {
      name: "Restore the gallery · $20",
    });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(button);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByText(label("en", "disabledReason"))).toBeTruthy();
    expect(screen.getByText(label("en", "notConfigured"))).toBeTruthy();
    expect(button.getAttribute("aria-describedby")).toBe("restore-reason");
  });

  it("F-21 AC-014 Restore posts to the route without a body and opens the Checkout address", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ url: "https://checkout.example/c/1" }),
    });
    show(stored);
    fireEvent.click(
      screen.getByRole("button", { name: "Restore the gallery · $20" }),
    );
    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith("https://checkout.example/c/1"),
    );
    expect(fetchMock).toHaveBeenCalledWith("/api/gallery/tok-1/restore", {
      method: "POST",
    });
  });

  it("F-21 AC-014 a failed start shows the banner and Try again, enabled", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 503,
      json: () => Promise.resolve({}),
    });
    show(stored);
    fireEvent.click(
      screen.getByRole("button", { name: "Restore the gallery · $20" }),
    );
    expect((await screen.findByRole("alert")).textContent).toBe(
      label("en", "failed"),
    );
    const retry = screen.getByRole("button", { name: "Try again · $20" });
    expect((retry as HTMLButtonElement).disabled).toBe(false);
    expect(assign).not.toHaveBeenCalled();
  });

  it("F-21 AC-015 a refusal that the gallery cannot be restored reads the page again", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 409,
      json: () => Promise.resolve({}),
    });
    show(stored);
    fireEvent.click(
      screen.getByRole("button", { name: "Restore the gallery · $20" }),
    );
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("F-21 AC-011 the Spanish labels have the same keys as the English ones and use the booking's page language", () => {
    const keys = (locale: string) =>
      Object.keys(
        (messagesFor(locale) as { Gallery: { closed: object } }).Gallery.closed,
      ).sort();
    expect(keys("es")).toEqual(keys("en"));
    show(stored, "es");
    expect(
      screen.getByText("Esta galería se cerró el 12 feb 2027."),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Restaurar la galería · $20" }),
    ).toBeTruthy();
    expect(screen.getByText(label("es", "stripeNote"))).toBeTruthy();
  });
});

describe("F-21 the closed page text", () => {
  it("F-21 AC-011 fills the fee, days and storage end from the offer, never from the text", async () => {
    const filled = await loadClosedText("en", {
      feeCents: 2550,
      days: 7,
      storedUntilOn: "Dec 14, 2027",
    });
    expect(filled?.offer).toContain("Restore for $25.50.");
    expect(filled?.offer).toContain("Reopens for 7 days.");
    expect(filled?.offer).toContain("Stored until Dec 14, 2027.");
    expect(filled?.advice).toBe("Back up twice.");
    expect(feeText(2000)).toBe("$20");
  });
});
