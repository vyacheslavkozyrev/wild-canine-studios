import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MAX_AUTO_REFRESHES,
  REFRESH_SECONDS,
  RestoreConfirming,
} from "../components/gallery/restore-confirming";
import { messageAt, renderInLocale } from "./intl-helpers";

// The return from Checkout (F-21 screen 04).

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

const label = (locale: string, key: string) =>
  String(messageAt(locale, `Gallery.confirming.${key}`));

describe("F-21 the return from Checkout", () => {
  it("F-21 AC-017 says the payment is being confirmed and offers Refresh, never that the gallery is open", () => {
    renderInLocale("en", <RestoreConfirming email="studio@example.com" />);
    expect(screen.getByText(label("en", "banner"))).toBeTruthy();
    expect(
      screen.getByRole("heading", { level: 1, name: label("en", "title") }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(
      screen
        .getByRole("link", { name: label("en", "write") })
        .getAttribute("href"),
    ).toBe("mailto:studio@example.com");
  });

  it("F-21 AC-017 reads the page again by itself a bounded number of times, then says so", () => {
    renderInLocale("en", <RestoreConfirming />);
    act(() => {
      vi.advanceTimersByTime(REFRESH_SECONDS * 1000 * (MAX_AUTO_REFRESHES + 5));
    });
    expect(refresh).toHaveBeenCalledTimes(MAX_AUTO_REFRESHES);
    expect(screen.getByText(label("en", "stopped"))).toBeTruthy();
    expect(screen.getByRole("button", { name: "Refresh" })).toBeTruthy();
  });

  it("F-21 AC-017 stops its timer when the page is left", () => {
    const { unmount } = renderInLocale("en", <RestoreConfirming />);
    unmount();
    act(() => {
      vi.advanceTimersByTime(REFRESH_SECONDS * 1000 * 3);
    });
    expect(refresh).not.toHaveBeenCalled();
  });

  it("F-21 AC-017 has the Spanish texts in usted", () => {
    renderInLocale("es", <RestoreConfirming />);
    expect(screen.getByText(label("es", "banner"))).toBeTruthy();
    expect(screen.getByRole("button", { name: "Actualizar" })).toBeTruthy();
  });
});
