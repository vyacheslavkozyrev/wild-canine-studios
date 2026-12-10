import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { PortfolioFilterItem } from "@wcs/core";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FiltersList } from "../components/admin/portfolio/filters-list";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";

// The add form and the rename panel of the filters page (F-31 screens 01 to 03).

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

const item = (key: string, en: string, es: string): PortfolioFilterItem => ({
  key,
  name: { en, es },
});

const FOUR = [
  item("dogs", "Dogs", "Perros"),
  item("pets-with-people", "Pets with People", "Mascotas con personas"),
  item("holiday", "Holiday", "Fiestas"),
  item("gotcha-day", "Gotcha Day", "Día de adopción"),
];

function show(filters: readonly PortfolioFilterItem[] = FOUR) {
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      <h1 id="title">Filters</h1>
      <FiltersList
        filters={filters.map((filter) => ({ filter, photoCount: 0 }))}
        labelledBy="title"
      />
    </NextIntlClientProvider>,
  );
}

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status });

/** The add form's two fields (the first two textboxes on the page). */
const addFields = () => {
  const boxes = screen.getAllByRole("textbox");
  return { en: boxes[0] as HTMLInputElement, es: boxes[1] as HTMLInputElement };
};

const type = (box: HTMLElement, value: string) =>
  fireEvent.change(box, { target: { value } });

const submitAdd = async () => {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: texts.add.submit }));
  });
};

describe("F-31 AC-007 add a filter", () => {
  it("F-31 AC-007 has a labelled English and Spanish field, each marked required", () => {
    show();
    const { en, es } = addFields();
    expect(en.labels?.[0]?.textContent).toContain(texts.add.english);
    expect(es.labels?.[0]?.textContent).toContain(texts.add.spanish);
    expect(screen.getAllByText(texts.add.required)).toHaveLength(2);
    expect(screen.getByText(texts.add.note)).toBeDefined();
  });

  it("F-31 AC-007 posts both names, shows the added message and clears the form", async () => {
    fetchMock.mockResolvedValue(reply(200, { id: "portfolioFilters" }));
    show();
    const { en, es } = addFields();
    type(en, "  Puppy Love ");
    type(es, "Amor de cachorros");
    await submitAdd();
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("/api/admin/portfolio/filters");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({
      name: { en: "Puppy Love", es: "Amor de cachorros" },
    });
    expect(screen.getByRole("status").textContent).toContain(texts.added);
    expect(refresh).toHaveBeenCalled();
    expect(en.value).toBe("");
    expect(es.value).toBe("");
  });

  it("F-31 AC-007 shows both wrong fields beside them, focuses the first and keeps the typed text", async () => {
    show();
    const { en, es } = addFields();
    type(en, "dogs");
    await submitAdd();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(en.getAttribute("aria-invalid")).toBe("true");
    expect(es.getAttribute("aria-invalid")).toBe("true");
    const duplicate = texts.errors.duplicate.replace("{name}", "dogs");
    const described = (box: HTMLElement) =>
      document.getElementById(`${box.id}-error`)?.textContent;
    expect(described(en)).toContain(duplicate);
    expect(described(es)).toContain("Enter the Spanish name.");
    expect(document.activeElement).toBe(en);
    expect(en.value).toBe("dogs");
  });

  it.each([
    ["empty English name", "  ", "Algo", "en", "Enter the English name."],
    [
      "name over 40 characters",
      "x".repeat(41),
      "Algo",
      "en",
      "Use 40 characters or fewer.",
    ],
    ["duplicate Spanish name", "Fresh", "perros", "es", "perros"],
  ])(
    "F-31 AC-007 refuses a %s before saving",
    async (_n, en, es, wrong, text) => {
      show();
      const boxes = addFields();
      type(boxes.en, en);
      type(boxes.es, es);
      await submitAdd();
      expect(fetchMock).not.toHaveBeenCalled();
      expect(boxes[wrong as "en" | "es"].getAttribute("aria-invalid")).toBe(
        "true",
      );
      expect(document.body.textContent).toContain(text);
    },
  );

  it("F-31 AC-007 shows a refusal of the server next to the field and keeps the text", async () => {
    fetchMock.mockResolvedValue(
      reply(400, { error: "duplicate_name", path: ["name", "en"] }),
    );
    show();
    const { en, es } = addFields();
    type(en, "Fresh");
    type(es, "Nuevo");
    await submitAdd();
    expect(en.getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(en);
    expect(document.body.textContent).toContain(
      texts.errors.duplicate.replace("{name}", "Fresh"),
    );
    expect(es.value).toBe("Nuevo");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("F-31 AC-007 shows the 12-filter message from the server beside the English name", async () => {
    fetchMock.mockResolvedValue(reply(400, { error: "invalid_count" }));
    show();
    const { en, es } = addFields();
    type(en, "Fresh");
    type(es, "Nuevo");
    await submitAdd();
    expect(en.getAttribute("aria-invalid")).toBe("true");
    expect(document.body.textContent).toContain(texts.limit);
  });

  it("F-31 AC-007 at 12 filters the form gives way to the limit message", () => {
    const twelve = Array.from({ length: 12 }, (_v, n) =>
      item(`f-${n}`, `F${n}`, `G${n}`),
    );
    show(twelve);
    expect(screen.getByText(texts.limit)).toBeDefined();
    expect(screen.queryByRole("button", { name: texts.add.submit })).toBeNull();
  });

  it("F-31 AC-007 shows Saving… and keeps the button inactive while the save runs, then the failure with the text kept", async () => {
    let finish: (response: Response) => void = () => {};
    fetchMock.mockReturnValue(
      new Promise<Response>((resolve) => {
        finish = resolve;
      }),
    );
    show();
    const { en, es } = addFields();
    type(en, "Fresh");
    type(es, "Nuevo");
    await submitAdd();
    const busy = screen.getByRole("button", {
      name: adminMessages.Admin.Form.saving,
    });
    expect((busy as HTMLButtonElement).disabled).toBe(true);
    await act(async () => finish(reply(500, {})));
    expect(screen.getByRole("alert").textContent).toContain(
      adminMessages.Admin.Form.failed,
    );
    expect(en.value).toBe("Fresh");
    expect(es.value).toBe("Nuevo");
    expect(
      (
        screen.getByRole("button", {
          name: texts.add.submit,
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
  });
});

describe("F-31 AC-008 rename a filter", () => {
  const open = () =>
    fireEvent.click(
      screen.getByRole("button", { name: "Rename Pets with People" }),
    );
  const panel = () => screen.getByRole("form", { name: /^Rename “/ });

  it("F-31 AC-008 opens a panel under the row with both names and the unchanged key", () => {
    show();
    open();
    const boxes = [...panel().querySelectorAll("input")];
    expect(boxes.map((box) => box.value)).toEqual([
      "Pets with People",
      "Mascotas con personas",
    ]);
    expect(panel().textContent).toContain("(pets-with-people) stays the same");
  });

  it("F-31 AC-008 puts the key and the new names to the route and shows Saved", async () => {
    fetchMock.mockResolvedValue(reply(200, {}));
    show();
    open();
    const boxes = [...panel().querySelectorAll("input")];
    type(boxes[0] as HTMLElement, "Pets and People");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Save" }));
    });
    const [, init] = fetchMock.mock.calls[0] ?? [];
    expect(init?.method).toBe("PUT");
    expect(JSON.parse(String(init?.body))).toEqual({
      key: "pets-with-people",
      name: { en: "Pets and People", es: "Mascotas con personas" },
    });
    expect(screen.getByRole("status").textContent).toContain(texts.saved);
    expect(refresh).toHaveBeenCalled();
    expect(screen.queryByRole("form", { name: /^Rename “/ })).toBeNull();
  });

  it("F-31 AC-008 allows the filter's own names and refuses another filter's", async () => {
    show();
    open();
    const boxes = [...panel().querySelectorAll("input")];
    type(boxes[0] as HTMLElement, "dogs");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Save" }));
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(boxes[0]?.getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(boxes[0]);
    expect(boxes[0]?.value).toBe("dogs");
  });

  it("F-31 AC-008 says Saving… with Save and Cancel inactive, then shows the failure and keeps the typed values", async () => {
    let finish: (response: Response) => void = () => {};
    fetchMock.mockReturnValue(
      new Promise<Response>((resolve) => {
        finish = resolve;
      }),
    );
    show();
    open();
    const boxes = [...panel().querySelectorAll("input")];
    type(boxes[0] as HTMLElement, "Pets and People");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Save" }));
    });
    const saving = screen.getByRole("button", { name: "Saving…" });
    expect((saving as HTMLButtonElement).disabled).toBe(true);
    expect(
      (
        screen.getByRole("button", {
          name: texts.renamePanel.cancel,
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    await act(async () => finish(reply(503, {})));
    expect(screen.getByRole("alert").textContent).toContain(
      adminMessages.Admin.Form.failed,
    );
    expect(boxes[0]?.value).toBe("Pets and People");
    expect(
      (screen.getByRole("button", { name: "Save" }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("F-31 AC-008 Cancel closes the panel and returns focus to Rename", async () => {
    show();
    open();
    fireEvent.click(
      screen.getByRole("button", { name: texts.renamePanel.cancel }),
    );
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: "Rename Pets with People" }),
      ),
    );
    expect(screen.queryByRole("form", { name: /^Rename “/ })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
