import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import type { GalleryPageView } from "@wcs/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GalleryView } from "../components/gallery/gallery-view";
import {
  noticeKindOf,
  paymentReturnOf,
  selectionModeOf,
} from "../components/gallery/order-state";
import { messageAt, renderInLocale } from "./intl-helpers";

// The return from Checkout and the states of the payment (F-19 screens 06 to 10).

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("../i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

afterEach(() => {
  cleanup();
  refresh.mockReset();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

type Selection = GalleryPageView["selection"];

function selectionOf(over: Partial<Selection>): Selection {
  return {
    chosenPhotoIds: ["p1", "p2"],
    selectedCount: 2,
    includedCount: 2,
    extraCount: 0,
    extraPhotoCents: 1000,
    missing: 0,
    lines: [
      { kind: "service", cents: 20000 },
      { kind: "deposit", cents: 2000 },
      { kind: "balance", cents: 18000 },
    ],
    totals: {
      serviceCents: 20000,
      referralDiscountCents: 0,
      depositCreditedCents: 2000,
      extrasCents: 0,
      balanceCents: 18000,
    },
    payable: "pay",
    balanceCents: 18000,
    orderStatus: "selecting",
    sessionVoid: false,
    ...over,
  };
}

function show(
  selection: Selection,
  payment?: "done" | "cancelled",
  locale = "en",
) {
  const view: GalleryPageView = {
    firstName: "Sam",
    serviceName: "Standard session",
    photoCount: 2,
    language: locale === "es" ? "es" : "en",
    closesAt: "2027-03-04T05:59:00.000Z",
    closesOn: "x",
    photos: ["p1", "p2", "p3"].map((id) => ({
      id,
      previewUrl: "x",
      width: 10,
      height: 8,
      selected: id !== "p3",
    })),
    total: 3,
    selection,
    delivery: {
      delivered: false,
      deliveredPhotoIds: [],
      deliveredCount: 0,
      zipState: "none",
    },
    page: { offset: 0, limit: 12 },
  };
  renderInLocale(
    locale,
    <GalleryView
      view={view}
      token="tok"
      advice=""
      pageNumber={1}
      payment={payment}
    />,
  );
}

const noticeText = () => screen.queryByRole("status")?.textContent ?? "";
const cardButton = () =>
  screen
    .getByRole("complementary")
    .querySelector("button") as HTMLButtonElement;

describe("F-19 the return from Checkout", () => {
  it.each([
    ["done", "done"],
    ["cancelled", "cancelled"],
    ["other", undefined],
    [undefined, undefined],
  ])("F-19 AC-016 reads ?payment=%s as %s", (value, expected) => {
    expect(paymentReturnOf(value)).toBe(expected);
  });

  it("F-19 AC-032 AC-016 awaiting payment after the success return says finishing, with the late line, and locks the selection", () => {
    show(selectionOf({ orderStatus: "awaiting_payment" }), "done");
    expect(noticeText()).toBe(
      "Payment received. We are finishing your order, this takes a moment. This page updates by itself. Still here after a few minutes? Write to us.",
    );
    expect(cardButton().textContent).toBe("Finishing…");
    expect(cardButton().disabled).toBe(true);
    const controls = screen.getAllByRole("button", { name: /^Select photo/ });
    expect(controls.length).toBeGreaterThan(0);
    for (const control of controls) {
      expect((control as HTMLButtonElement).disabled).toBe(true);
    }
  });

  it("F-19 AC-032 looks at the order again on an interval while finishing, and not otherwise", () => {
    vi.useFakeTimers();
    show(selectionOf({ orderStatus: "awaiting_payment" }), "done");
    act(() => {
      vi.advanceTimersByTime(9000);
    });
    expect(refresh).toHaveBeenCalledTimes(3);
    cleanup();
    refresh.mockReset();
    show(selectionOf({ orderStatus: "selecting" }), "done");
    act(() => {
      vi.advanceTimersByTime(9000);
    });
    expect(refresh).not.toHaveBeenCalled();
  });

  it("F-19 AC-032 the address alone changes no state: success return on a selecting order shows no finishing notice", () => {
    show(selectionOf({}), "done");
    expect(noticeText()).toBe("");
    expect(cardButton().textContent).toBe("Pay $180.00");
  });

  it("F-19 AC-022 the cancel return says nothing was charged and keeps the selection editable", () => {
    show(selectionOf({ orderStatus: "awaiting_payment" }), "cancelled");
    expect(noticeText()).toBe(
      "Payment cancelled. Nothing was charged. You can change your photos and pay when you are ready.",
    );
    expect(cardButton().textContent).toBe("Pay $180.00");
    expect(cardButton().disabled).toBe(false);
    const controls = screen.getAllByRole("button", { name: /^Select photo/ });
    expect((controls[0] as HTMLButtonElement).disabled).toBe(false);
  });
});

describe("F-19 a void session", () => {
  it("F-19 AC-020 shows the void notice when the view says so, and Pay starts a new session", () => {
    show(selectionOf({ sessionVoid: true }));
    expect(noticeText()).toBe(
      "Your earlier payment page is no longer valid because the selection changed or it expired. Use Pay to start a new one.",
    );
    expect(cardButton().textContent).toBe("Pay $180.00");
    expect(cardButton().disabled).toBe(false);
  });

  it("F-19 AC-020 no void notice when the view does not say so", () => {
    show(selectionOf({}));
    expect(noticeText()).toBe("");
  });
});

describe("F-19 a payment that could not start", () => {
  it("F-19 AC-019 says so in plain words with Try again, and Try again presses Pay once more", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 502 })
      .mockResolvedValueOnce({ ok: false, status: 502 });
    vi.stubGlobal("fetch", fetchMock);
    show(selectionOf({}));
    fireEvent.click(cardButton());
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(
      "We could not start the payment. Nothing was charged. Please try again in a moment.",
    );
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(cardButton().textContent).toBe("Try again");
    fireEvent.click(cardButton());
    await screen.findByRole("alert");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("F-19 the paid state", () => {
  const paid = () =>
    selectionOf({
      orderStatus: "paid",
      chosenPhotoIds: ["p1", "p2"],
    });

  it("F-19 AC-025 AC-032 shows the paid notice, Paid on the card, no select controls and the chosen photos marked", () => {
    show(paid());
    expect(noticeText()).toBe(
      "Payment received. Thank you! Your selection is final. Downloads come next.",
    );
    const text = screen.getByRole("complementary").textContent ?? "";
    expect(text).toContain("Paid$180.00");
    expect(text).not.toContain("Balance due");
    expect(text).toContain("Paid · selection is final");
    expect(screen.queryAllByRole("button", { name: /^Select photo/ })).toEqual(
      [],
    );
    expect(
      screen.getByRole("complementary").querySelector("button"),
    ).toBeNull();
    expect(screen.getAllByText("Chosen")).toHaveLength(2);
  });

  it("F-19 AC-032 the paid state does not poll", () => {
    vi.useFakeTimers();
    show(paid(), "done");
    act(() => {
      vi.advanceTimersByTime(9000);
    });
    expect(refresh).not.toHaveBeenCalled();
  });

  it("F-19 AC-025 the paid order is read-only whatever the address says", () => {
    expect(
      selectionModeOf({ orderStatus: "paid", sessionVoid: false }, "cancelled"),
    ).toBe("final");
    expect(
      noticeKindOf(
        { orderStatus: "paid", sessionVoid: true },
        "cancelled",
        true,
      ),
    ).toBe("paid");
  });
});

describe("F-19 the texts in Spanish", () => {
  it("F-19 AC-045 every notice and order key has a Spanish text, in usted", () => {
    for (const key of [
      "notice.finishing",
      "notice.finishingLate",
      "notice.cancelled",
      "notice.failed",
      "notice.voided",
      "notice.paid",
      "order.paid",
      "order.paidFinal",
      "order.tryAgain",
      "order.finishing",
      "order.viewOrder",
      "chosenTag",
    ]) {
      expect(messageAt("es", `Gallery.view.${key}`)).toEqual(
        expect.any(String),
      );
      expect(messageAt("en", `Gallery.view.${key}`)).toEqual(
        expect.any(String),
      );
    }
  });

  it("F-19 AC-045 shows the Spanish finishing notice", () => {
    show(selectionOf({ orderStatus: "awaiting_payment" }), "done", "es");
    expect(noticeText()).toContain("Pago recibido.");
    expect(noticeText()).toContain("Escríbanos.");
  });
});

describe("F-19 the phone order sheet keeps the focus inside", () => {
  it("F-19 AC-047 Tab and Shift+Tab wrap inside the open sheet", () => {
    show(selectionOf({}));
    fireEvent.click(screen.getByRole("button", { name: "Review and pay" }));
    const dialog = screen.getByRole("dialog");
    const stops = Array.from(
      dialog.querySelectorAll<HTMLElement>("button:not(:disabled)"),
    );
    const first = stops[0] as HTMLElement;
    const last = stops[stops.length - 1] as HTMLElement;
    last.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);
    screen.getByRole("button", { name: "Review and pay" }).focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(dialog.contains(document.activeElement)).toBe(true);
  });
});
