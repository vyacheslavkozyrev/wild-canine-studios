import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import type { GalleryPageView } from "@wcs/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GalleryView } from "../components/gallery/gallery-view";
import { renderInLocale } from "./intl-helpers";

// The order card, the pay button and the phone bar and sheet (F-19 screens 02 to 05, 11, 12, 15).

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
  vi.unstubAllGlobals();
});

type Selection = GalleryPageView["selection"];

const totals = {
  serviceCents: 20000,
  referralDiscountCents: 2000,
  depositCreditedCents: 2000,
  extrasCents: 2000,
  balanceCents: 18000,
};

function selectionOf(over: Partial<Selection>): Selection {
  const chosenPhotoIds = Array.from({ length: 27 }, (_, i) => `p${i + 1}`);
  return {
    chosenPhotoIds,
    selectedCount: 27,
    includedCount: 25,
    extraCount: 2,
    extraPhotoCents: 1000,
    missing: 0,
    lines: [
      { kind: "service", cents: 20000 },
      { kind: "discount", cents: 2000, percent: 10 },
      { kind: "extras", cents: 2000, count: 2, unitCents: 1000 },
      { kind: "deposit", cents: 2000 },
      { kind: "balance", cents: 18000 },
    ],
    totals,
    payable: "pay",
    balanceCents: 18000,
    orderStatus: "selecting",
    sessionVoid: false,
    ...over,
  };
}

function show(locale: string, selection: Selection) {
  const view: GalleryPageView = {
    firstName: "Sam",
    serviceName: locale === "es" ? "Sesión Estándar" : "Standard session",
    photoCount: 25,
    language: locale === "es" ? "es" : "en",
    closesAt: "2027-03-04T05:59:00.000Z",
    closesOn: "x",
    photos: Array.from({ length: 3 }, (_, i) => ({
      id: `p${i + 1}`,
      previewUrl: "x",
      width: 10,
      height: 8,
      selected: false,
    })),
    total: 40,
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
    <GalleryView view={view} token="tok" advice="" pageNumber={1} />,
  );
}

const card = () => screen.getByRole("complementary");
const cardText = () => card().textContent ?? "";
const cardButton = () =>
  card().querySelector("button") as unknown as HTMLButtonElement;

describe("F-19 the order card", () => {
  it("F-19 AC-009 AC-010 AC-013 shows the lines from the server, extras not discounted, and Pay with the amount", () => {
    show("en", selectionOf({}));
    const text = cardText();
    expect(text).toContain("Standard session$200.00");
    expect(text).toContain("Referral discount (10%)−$20.00");
    expect(text).toContain("Extras: 2 × $10.00$20.00");
    expect(text).toContain("Deposit paid−$20.00");
    expect(text).toContain("Balance due$180.00");
    expect(text).toContain("Extras are not discounted.");
    expect(text).toContain("You can change your selection until you pay.");
    expect(cardButton().textContent).toBe("Pay $180.00");
    expect(cardButton().disabled).toBe(false);
  });

  it("F-19 AC-009 AC-010 shows no discount line and no extras for 25 photos without a referral", () => {
    show(
      "en",
      selectionOf({
        chosenPhotoIds: Array.from({ length: 25 }, (_, i) => `p${i + 1}`),
        selectedCount: 25,
        extraCount: 0,
        lines: [
          { kind: "service", cents: 20000 },
          { kind: "deposit", cents: 2000 },
          { kind: "balance", cents: 18000 },
        ],
      }),
    );
    expect(cardText()).not.toContain("Referral discount");
    expect(cardText()).toContain("Extras: none$0.00");
    expect(cardText()).toContain("Photos above 25 cost $10 each.");
  });

  it("F-19 AC-012 disables Pay with the reason and shows no total below the included count", () => {
    show(
      "en",
      selectionOf({
        chosenPhotoIds: Array.from({ length: 22 }, (_, i) => `p${i + 1}`),
        selectedCount: 22,
        extraCount: 0,
        missing: 3,
      }),
    );
    expect(cardText()).toContain("Choose 3 more photos to continue.");
    expect(cardText()).toContain("The total appears once you have chosen 25.");
    expect(cardText()).not.toContain("Balance due");
    expect(cardButton().textContent).toBe("Pay balance");
    expect(cardButton().disabled).toBe(true);
    expect(cardText()).toContain("Choose 3 more to pay");
  });

  it("F-19 AC-040 replaces Pay with Confirm selection for a zero balance and posts to confirm", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    show(
      "en",
      selectionOf({
        payable: "confirm",
        balanceCents: 0,
        lines: [
          { kind: "service", cents: 20000 },
          { kind: "deposit", cents: 20000 },
          { kind: "balance", cents: 0 },
        ],
      }),
    );
    expect(cardText()).toContain("Nothing is due. Confirm to receive");
    expect(cardButton().textContent).toBe("Confirm selection");
    fireEvent.click(cardButton());
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/gallery/tok/confirm",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("F-19 AC-042 disables Pay with the reason when the balance is too small", () => {
    show("en", selectionOf({ payable: "too_small", balanceCents: 20 }));
    expect(cardButton().disabled).toBe(true);
    expect(cardText()).toContain("Amount too small to charge");
    expect(cardText()).toContain("Please contact the studio");
  });

  it("F-19 AC-015 posts to pay, shows the busy label and goes to the returned address", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { assign });
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ url: "https://checkout.example/s" }), {
            status: 200,
          }),
      ),
    );
    show("en", selectionOf({}));
    fireEvent.click(cardButton());
    expect(cardButton().textContent).toBe("Opening payment…");
    expect(cardButton().disabled).toBe(true);
    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith("https://checkout.example/s"),
    );
  });

  it("F-19 AC-018 keeps Pay enabled when payments are not set up and shows the refusal on press", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: "not_configured" }), {
            status: 503,
          }),
      ),
    );
    show("en", selectionOf({ payable: "not_set_up" }));
    expect(cardButton().disabled).toBe(false);
    fireEvent.click(cardButton());
    await waitFor(() => screen.getByRole("alert"));
    expect(screen.getByRole("alert").textContent).toContain(
      "Payments are not set up yet",
    );
    expect(cardButton().disabled).toBe(false);
  });

  it("F-19 AC-002 AC-009 refreshes the server lines after a saved tick and holds Pay until they agree", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}", { status: 200 })),
    );
    show("en", selectionOf({}));
    fireEvent.click(
      screen.getAllByRole("button", {
        name: /^Select photo/,
      })[0] as HTMLElement,
    );
    expect(cardButton().disabled).toBe(true);
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(cardText()).toContain("26 chosen · 25 included");
  });

  it("F-19 AC-045 shows the Spanish card", () => {
    show("es", selectionOf({}));
    expect(cardText()).toContain("Su pedido");
    expect(cardText()).toContain("27 elegidas · 25 incluidas");
    expect(cardText()).toContain("Descuento por referido (10%)−$20.00");
    expect(cardText()).toContain("Saldo a pagar$180.00");
    expect(cardText()).toContain("Los extras no tienen descuento.");
    expect(cardButton().textContent).toBe("Pagar $180.00");
  });
});

describe("F-19 the phone bar and order sheet", () => {
  it("F-19 AC-047 AC-045 shows the balance in the bar and opens the sheet with Pay and Back to photos", () => {
    show("es", selectionOf({}));
    const bar = screen.getByRole("region", { name: "Su pedido" });
    expect(bar.textContent).toContain("Saldo a pagar$180.00");
    fireEvent.click(screen.getByRole("button", { name: "Revisar y pagar" }));
    const sheet = screen.getByRole("dialog", { name: "Resumen del pedido" });
    expect(sheet.textContent).toContain("Pagar $180.00");
    expect(sheet.textContent).toContain(
      "Puede cambiar su selección hasta pagar.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Volver a las fotos" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("F-19 AC-047 closes the sheet with Escape", () => {
    show("en", selectionOf({}));
    fireEvent.click(screen.getByRole("button", { name: "Review and pay" }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
