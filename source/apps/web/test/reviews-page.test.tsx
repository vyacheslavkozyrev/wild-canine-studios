import { cleanup, screen, within } from "@testing-library/react";
import type { PublishedReviews } from "@wcs/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ReviewsPage from "../app/[locale]/reviews/page";
import { messageAt, messagesFor, renderInLocale } from "./intl-helpers";

// The public reviews page (F-22 screens 08 to 10; AC-014, AC-031 to AC-039).

const state = vi.hoisted(() => ({
  reviews: undefined as unknown,
  failure: false,
  tags: [] as string[][],
}));

vi.mock("../site/content", () => ({
  publishedReviewList: () =>
    state.failure
      ? Promise.reject(new Error("content read failed: review unavailable"))
      : Promise.resolve(state.reviews),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("../i18n/navigation", () => ({
  Link: ({
    href,
    children,
    className,
  }: {
    href: string;
    children: React.ReactNode;
    className?: string;
  }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));
vi.mock(
  "next-intl/server",
  async () => (await import("./intl-helpers")).intlServer,
);

beforeEach(() => {
  state.failure = false;
});
afterEach(cleanup);

const params = (locale: string) => ({ params: Promise.resolve({ locale }) });

const three: PublishedReviews = {
  average: 4,
  count: 3,
  reviews: [
    {
      shownName: "Sam O.",
      rating: 5,
      text: "Line one\nLine two <b>bold</b> **x** [a](http://x.test)",
      language: "en",
      submittedAt: "2026-12-18T15:00:00.000Z",
      disclosures: ["discountOrGift"],
    },
    {
      shownName: "Maria G.",
      rating: 4,
      text: "Fue una sesión tranquila.",
      language: "es",
      submittedAt: "2026-12-09T15:00:00.000Z",
      disclosures: [],
    },
    {
      shownName: "Jo K.",
      rating: 3,
      text: "Nice.",
      language: "en",
      submittedAt: "2026-11-28T15:00:00.000Z",
      disclosures: ["discountOrGift", "businessConnection"],
    },
  ],
};

async function show(locale: string, reviews: PublishedReviews) {
  state.reviews = reviews;
  return renderInLocale(locale, await ReviewsPage(params(locale)));
}

describe("F-22 the reviews page", () => {
  it("F-22 AC-031 lists the reviews in order with name, stars, text, date and language", async () => {
    await show("en", three);
    const items = within(
      screen.getByRole("list", { name: "Published reviews" }),
    ).getAllByRole("listitem", { hidden: false });
    const cards = items.filter((li) => li.querySelector("h2") !== null);
    expect(cards.map((c) => c.querySelector("h2")?.textContent)).toEqual([
      "Sam O.",
      "Maria G.",
      "Jo K.",
    ]);
    expect(cards[0]?.textContent).toContain("Dec 18, 2026");
    expect(within(cards[0] as HTMLElement).getByText("EN")).toBeTruthy();
    expect(within(cards[1] as HTMLElement).getByText("ES")).toBeTruthy();
    expect(
      within(cards[1] as HTMLElement).getByRole("img", {
        name: "4 out of 5",
      }),
    ).toBeTruthy();
  });

  it("F-22 AC-014 shows the text as plain text with line breaks kept", async () => {
    const { container } = await show("en", three);
    const text = screen.getByText(/Line one/);
    expect(text.textContent).toBe(
      "Line one\nLine two <b>bold</b> **x** [a](http://x.test)",
    );
    expect(text.querySelector("b, a, strong")).toBeNull();
    expect(
      container.querySelectorAll("b, strong, a[href*='x.test']"),
    ).toHaveLength(0);
  });

  it("F-22 AC-032 shows the disclosures in words and none for a review without", async () => {
    await show("en", three);
    expect(screen.getAllByText("Received a discount or gift")).toHaveLength(2);
    expect(screen.getAllByText("Connected to the business")).toHaveLength(1);
    const maria = screen.getByText("Maria G.").closest("li") as HTMLElement;
    expect(within(maria).queryByText(/discount|Connected/)).toBeNull();
  });

  it("F-22 AC-032 gives the disclosures in the page's language", async () => {
    await show("es", three);
    expect(screen.getAllByText("Recibió un descuento o regalo")).toHaveLength(
      2,
    );
  });

  it("F-22 AC-033 the empty state names no sample review and shows no average", async () => {
    await show("en", { average: undefined, count: 0, reviews: [] });
    expect(screen.getByText("No reviews yet")).toBeTruthy();
    expect(
      screen.getByText(/never post sample or invented reviews/),
    ).toBeTruthy();
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.queryByText(/out of 5/)).toBeNull();
    expect(screen.queryByText(/published review/)).toBeNull();
  });

  it("F-22 AC-034 shows the average with one decimal and the count above the list", async () => {
    await show("en", { ...three, average: 4.7, count: 6 });
    expect(screen.getByText("4.7")).toBeTruthy();
    expect(screen.getByText("6 published reviews")).toBeTruthy();
    expect(screen.getByRole("img", { name: "4.7 out of 5" })).toBeTruthy();
    cleanup();
    await show("en", { ...three, average: 4, count: 1 });
    expect(screen.getByText("4.0")).toBeTruthy();
    expect(screen.getByText("1 published review")).toBeTruthy();
  });

  it("F-22 AC-035 states the policy and links the policy page in the page's language", async () => {
    await show("en", three);
    expect(screen.getByText(/published unedited/)).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Read the review policy" }),
    ).toHaveProperty("pathname", "/policies/reviews");
    cleanup();
    await show("en", { average: undefined, count: 0, reviews: [] });
    expect(
      screen.getByRole("link", { name: "Read the review policy" }),
    ).toBeTruthy();
  });

  it("F-22 AC-036 the Spanish page uses its texts and formats the date and the average in Spanish", async () => {
    await show("es", { ...three, average: 4.7, count: 6 });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "Reseñas",
    );
    expect(screen.getByText("6 reseñas publicadas")).toBeTruthy();
    expect(screen.getByText("4,7")).toBeTruthy();
    expect(screen.getByText(/18 dic/)).toBeTruthy();
    expect(screen.getByRole("img", { name: "4,7 de 5" })).toBeTruthy();
  });

  it("F-22 AC-036 both message files have the same Reviews keys", () => {
    const keys = (value: unknown, prefix = ""): string[] =>
      typeof value === "object" && value !== null
        ? Object.entries(value).flatMap(([k, v]) => keys(v, `${prefix}${k}.`))
        : [prefix];
    expect(keys(messageAt("es", "Reviews")).sort()).toEqual(
      keys(messageAt("en", "Reviews")).sort(),
    );
    expect(messagesFor("en")).toBeTruthy();
  });

  it("F-22 AC-037 a failed read throws so the error page answers", async () => {
    state.failure = true;
    await expect(ReviewsPage(params("en"))).rejects.toThrow(
      "review unavailable",
    );
  });

  it("F-22 AC-037 an unknown locale is not found", async () => {
    await expect(ReviewsPage(params("fr"))).rejects.toThrow("NOT_FOUND");
  });

  it("F-22 AC-038 the page holds only the fields of a published review", async () => {
    const { container } = await show("en", three);
    expect(container.innerHTML).not.toMatch(/@|bookingId|tokenHash/);
  });
});
