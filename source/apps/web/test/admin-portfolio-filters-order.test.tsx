import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import type { PortfolioFilterItem } from "@wcs/core";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FiltersList } from "../components/admin/portfolio/filters-list";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";

// Move up / Move down on the filters page (F-31 AC-009; screens 01 and 10).

const refresh = vi.fn();
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), refresh }),
}));

const texts = adminMessages.Admin.PortfolioFilters;
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const item = (key: string, en: string): PortfolioFilterItem => ({
  key,
  name: { en, es: `${en} es` },
});

const THREE = [item("a", "Alpha"), item("b", "Beta"), item("c", "Gamma")];

function show() {
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      <h1 id="title">Filters</h1>
      <FiltersList
        filters={THREE.map((filter) => ({ filter, photoCount: 0 }))}
        labelledBy="title"
      />
    </NextIntlClientProvider>,
  );
}

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status });

const button = (name: string) => screen.getByRole("button", { name });
const rowNames = () =>
  screen.getAllByRole("rowheader").map((cell) => cell.textContent);

async function press(name: string) {
  await act(async () => {
    fireEvent.click(button(name));
  });
}

describe("F-31 AC-009 Move up and Move down", () => {
  it("F-31 AC-009 names the buttons with the English name; none above the first or below the last", () => {
    show();
    const labels = screen
      .getAllByRole("row")
      .slice(1)
      .map((row) =>
        [...row.querySelectorAll("button")]
          .map((b) => b.getAttribute("aria-label"))
          .filter((label) => label?.startsWith("Move")),
      );
    expect(labels).toEqual([
      ["Move Alpha down"],
      ["Move Beta up", "Move Beta down"],
      ["Move Gamma up"],
    ]);
    expect(button("Move Beta up").textContent).toBe(texts.move.up);
  });

  it("F-31 AC-009 a press swaps with the neighbour, sends every key, shows the saved message and keeps focus", async () => {
    fetchMock.mockResolvedValue(reply(200, { id: "portfolioFilters" }));
    show();
    button("Move Gamma up").focus();
    await press("Move Gamma up");
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("/api/admin/portfolio/filters/order");
    expect(init?.method).toBe("PUT");
    expect(JSON.parse(String(init?.body))).toEqual({ keys: ["a", "c", "b"] });
    expect(rowNames()).toEqual(["Alpha", "Gamma", "Beta"]);
    expect(screen.getByRole("status").textContent).toBe(texts.orderSaved);
    expect(document.activeElement).toBe(button("Move Gamma up"));
  });

  it("F-31 AC-009 a filter moved to an end keeps focus on its other Move button", async () => {
    fetchMock.mockResolvedValue(reply(200, {}));
    show();
    await press("Move Beta up");
    expect(rowNames()).toEqual(["Beta", "Alpha", "Gamma"]);
    expect(document.activeElement).toBe(button("Move Beta down"));
  });

  it("F-31 AC-009 every Move button is inactive while saving and a second press sends nothing", async () => {
    let answer: (response: Response) => void = () => undefined;
    fetchMock.mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        answer = resolve;
      }),
    );
    show();
    await press("Move Alpha down");
    const all = screen.getAllByRole("button", { name: /^Move / });
    expect(all.map((b) => b.getAttribute("aria-disabled"))).toEqual(
      all.map(() => "true"),
    );
    await press("Move Alpha down");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(async () => {
      answer(reply(200, {}));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(
      screen
        .getAllByRole("button", { name: /^Move / })
        .every((b) => b.getAttribute("aria-disabled") === null),
    ).toBe(true);
  });

  it.each([
    ["the route is unavailable", () => reply(503, { error: "unavailable" })],
    [
      "the route refuses the order",
      () => reply(400, { error: "invalid_order" }),
    ],
    ["the network fails", () => Response.error()],
  ])(
    "F-31 AC-009 restores the list and shows the failure when %s",
    async (_name, answer) => {
      fetchMock.mockResolvedValue(answer());
      show();
      await press("Move Gamma up");
      expect(rowNames()).toEqual(["Alpha", "Beta", "Gamma"]);
      expect(screen.getByRole("alert").textContent).toContain(
        texts.orderFailed,
      );
    },
  );
});
