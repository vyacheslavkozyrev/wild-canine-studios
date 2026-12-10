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

// Remove on the filters page (F-31 AC-010; screens 02, 04 and 10).

const refresh = vi.fn();
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), refresh }),
}));

const texts = adminMessages.Admin.PortfolioFilters;
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  refresh.mockReset();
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

function show(rows: readonly [PortfolioFilterItem, number][]) {
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      <h1 id="title">Filters</h1>
      <FiltersList
        filters={rows.map(([filter, photoCount]) => ({ filter, photoCount }))}
        labelledBy="title"
      />
    </NextIntlClientProvider>,
  );
}

const TWO: [PortfolioFilterItem, number][] = [
  [item("holiday", "Holiday"), 3],
  [item("puppy-love", "Puppy Love"), 0],
];

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status });

const button = (name: string) => screen.getByRole("button", { name });
async function press(name: string) {
  await act(async () => {
    fireEvent.click(button(name));
  });
}

describe("F-31 AC-010 Remove a filter", () => {
  it("F-31 AC-010 a filter in use is refused on the page, with no dialog and no request", async () => {
    show(TWO);
    await press("Remove Holiday");
    expect(screen.getByRole("alert").textContent).toContain(
      "Holiday is used by 3 photos. Change those photos first.",
    );
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("F-31 AC-010 the last filter is refused on the page", async () => {
    show([[item("dogs", "Dogs"), 0]]);
    await press("Remove Dogs");
    expect(screen.getByRole("alert").textContent).toContain(texts.remove.last);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("F-31 AC-010 an unused filter asks first, with focus on Keep; Keep sends nothing", async () => {
    show(TWO);
    await press("Remove Puppy Love");
    expect(screen.getByRole("alertdialog")).toBeDefined();
    expect(screen.getByText("Remove the filter Puppy Love?")).toBeDefined();
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: texts.remove.keep }),
    );
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: texts.remove.keep }));
    });
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("F-31 AC-010 the dialog traps Tab, closes on Escape and gives focus back to Remove", async () => {
    show(TWO);
    const remove = button("Remove Puppy Love");
    remove.focus();
    await press("Remove Puppy Love");
    const keep = screen.getByRole("button", { name: texts.remove.keep });
    const confirm = screen.getByRole("button", { name: texts.remove.confirm });
    confirm.focus();
    fireEvent.keyDown(confirm, { key: "Tab" });
    expect(document.activeElement).toBe(keep);
    fireEvent.keyDown(keep, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(confirm);
    await act(async () => {
      fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Escape" });
    });
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(document.activeElement).toBe(remove);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("F-31 AC-010 Remove sends the key, shows the removed message and reloads the list", async () => {
    fetchMock.mockResolvedValue(reply(200, {}));
    show(TWO);
    await press("Remove Puppy Love");
    await press(texts.remove.confirm);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("/api/admin/portfolio/filters");
    expect(init?.method).toBe("DELETE");
    expect(JSON.parse(String(init?.body))).toEqual({ key: "puppy-love" });
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByRole("status").textContent).toBe(texts.remove.done);
    expect(refresh).toHaveBeenCalled();
  });

  it.each([
    [
      "filter_in_use",
      "Puppy Love is used by 1 photo. Change those photos first.",
    ],
    ["last_filter", texts.remove.last],
  ])(
    "F-31 AC-010 a 409 %s from the route is shown on the page",
    async (code, text) => {
      fetchMock.mockResolvedValue(reply(409, { error: code }));
      show(TWO);
      await press("Remove Puppy Love");
      await press(texts.remove.confirm);
      expect(screen.queryByRole("alertdialog")).toBeNull();
      expect(screen.getByRole("alert").textContent).toContain(text);
      expect(refresh).not.toHaveBeenCalled();
    },
  );

  it("F-31 AC-010 a failed request keeps the dialog and says so", async () => {
    fetchMock.mockResolvedValue(reply(503, { error: "unavailable" }));
    show(TWO);
    await press("Remove Puppy Love");
    await press(texts.remove.confirm);
    expect(screen.getByRole("alertdialog")).toBeDefined();
    expect(screen.getByText(texts.remove.failed)).toBeDefined();
    expect(refresh).not.toHaveBeenCalled();
  });
});
