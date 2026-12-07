import type { ServiceDocument } from "@wcs/core";
import { CATALOG_TAG, type Repositories } from "@wcs/server";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { getServerSession } from "next-auth/next";
import { revalidateTag } from "next/cache";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ServicesPage from "../app/admin/(frame)/services/page";
import * as orderRoute from "../app/api/admin/services/order/route";
import { ORDER_URL } from "../components/admin/services/services-order";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";
import { setLaunchContent } from "./content-helpers";

// Move up / Move down on `/admin/services` (F-11 screens 01, 02, 05, 13).

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  unstable_cache: (read: () => Promise<unknown>) => read,
}));

const texts = adminMessages.Admin.Services;
const fetchMock = vi.fn<typeof fetch>();
let repositories: Repositories;

beforeEach(async () => {
  vi.stubEnv("ADMIN_EMAIL", "owner@example.com");
  vi.stubEnv("AUTH_SECRET", "secret-value-for-tests-only-0123456789");
  vi.stubEnv("AUTH_GOOGLE_ID", "google-client-id-value");
  vi.stubEnv("AUTH_GOOGLE_SECRET", "google-client-secret-value");
  vi.stubEnv("AUTH_URL", "https://wildcaninestudios.com");
  // The guard writes NEXTAUTH_URL; undone after each test.
  vi.stubEnv("NEXTAUTH_URL", undefined);
  vi.mocked(getServerSession).mockResolvedValue({
    user: { email: "owner@example.com", name: "Google Name" },
    expires: "2027-01-01",
  });
  vi.mocked(revalidateTag).mockClear();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  repositories = await setLaunchContent();
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function renderServices() {
  const page: ReactNode = await ServicesPage();
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      {page}
    </NextIntlClientProvider>,
  );
}

/** The service names in the order the list shows them. */
const names = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => row.querySelector("a")?.textContent);

/** Each row's Move buttons by accessible name. */
const moveButtons = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) =>
      [...row.querySelectorAll("button")].map((button) =>
        button.getAttribute("aria-label"),
      ),
    );

const button = (name: string) => screen.getByRole("button", { name });

/** The Move buttons; the page's other buttons belong to the prices form. */
const allMoveButtons = () => screen.getAllByRole("button", { name: /^Move / });

async function press(name: string) {
  await act(async () => {
    fireEvent.click(button(name));
  });
}

/** An answer of the route that waits until `answer()` is called. */
function pendingAnswer() {
  let answer: (response: Response) => void = () => undefined;
  fetchMock.mockReturnValueOnce(
    new Promise<Response>((resolve) => {
      answer = resolve;
    }),
  );
  return (response: Response) =>
    act(async () => {
      answer(response);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
}

/** The fetch goes to the real order route, as the browser's would. */
function forwardToRoute() {
  fetchMock.mockImplementation((url, init) =>
    orderRoute.PUT(
      new Request(`https://wildcaninestudios.com${String(url)}`, {
        ...init,
        headers: {
          origin: "https://wildcaninestudios.com",
          "content-type": "application/json",
        },
      }),
      {},
    ),
  );
}

const storedOrder = async () => {
  const listed = await repositories.services.list();
  if (!listed.ok) throw new Error("no services");
  return [...listed.value]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map(({ id, sortOrder }) => [id, sortOrder]);
};

describe("F-11 AC-015 Move up and Move down", () => {
  it("F-11 AC-015 each row has Move buttons named with the service; none above the first or below the last", async () => {
    await renderServices();
    expect(
      screen
        .getAllByRole("columnheader")
        .map((header) => header.textContent)
        .at(-1),
    ).toBe(texts.columns.order);
    expect(moveButtons()).toEqual([
      ["Move Holiday mini down"],
      ["Move Gotcha Day up", "Move Gotcha Day down"],
      ["Move Standard up"],
    ]);
    expect(button("Move Gotcha Day up").textContent).toBe(texts.move.up);
    expect(button("Move Gotcha Day down").textContent).toBe(texts.move.down);
  });

  it('F-11 AC-015 a press swaps the service with its neighbour, saves sort orders 1, 2, 3 at once, shows "Order saved…" and keeps focus on the moved button', async () => {
    forwardToRoute();
    await renderServices();
    button("Move Standard up").focus();
    await press("Move Standard up");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(ORDER_URL);
    expect(init?.method).toBe("PUT");
    expect(JSON.parse(String(init?.body))).toEqual({
      ids: ["holiday-mini", "standard", "gotcha-day"],
    });
    expect(names()).toEqual(["Holiday mini", "Standard", "Gotcha Day"]);
    expect(await storedOrder()).toEqual([
      ["holiday-mini", 1],
      ["standard", 2],
      ["gotcha-day", 3],
    ]);
    expect(vi.mocked(revalidateTag)).toHaveBeenCalledWith(CATALOG_TAG, {
      expire: 0,
    });
    expect(screen.getByRole("status").textContent).toBe(texts.orderSaved);
    expect(document.activeElement).toBe(button("Move Standard up"));
    expect(moveButtons()).toEqual([
      ["Move Holiday mini down"],
      ["Move Standard up", "Move Standard down"],
      ["Move Gotcha Day up"],
    ]);
  });

  it("F-11 AC-015 pressing the moved button again keeps moving the same service", async () => {
    forwardToRoute();
    await renderServices();
    await press("Move Standard up");
    await press("Move Standard up");
    expect(names()).toEqual(["Standard", "Holiday mini", "Gotcha Day"]);
    expect(await storedOrder()).toEqual([
      ["standard", 1],
      ["holiday-mini", 2],
      ["gotcha-day", 3],
    ]);
  });

  it("F-11 AC-015 a service moved to an end keeps focus on its other Move button", async () => {
    forwardToRoute();
    await renderServices();
    await press("Move Gotcha Day up");
    expect(names()).toEqual(["Gotcha Day", "Holiday mini", "Standard"]);
    expect(document.activeElement).toBe(button("Move Gotcha Day down"));
    await press("Move Holiday mini down");
    expect(names()).toEqual(["Gotcha Day", "Standard", "Holiday mini"]);
    expect(document.activeElement).toBe(button("Move Holiday mini up"));
  });

  it("F-11 AC-015 every Move button is inactive while the order saves, keeps focus, and a second press sends nothing", async () => {
    const answer = pendingAnswer();
    await renderServices();
    await press("Move Holiday mini down");
    const all = allMoveButtons();
    expect(all.map((b) => b.getAttribute("aria-disabled"))).toEqual(
      all.map(() => "true"),
    );
    expect(all.every((b) => !b.hasAttribute("disabled"))).toBe(true);
    expect(document.activeElement).toBe(button("Move Holiday mini down"));
    await press("Move Holiday mini down");
    await press("Move Gotcha Day down");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(names()).toEqual(["Gotcha Day", "Holiday mini", "Standard"]);
    expect(document.activeElement).toBe(button("Move Holiday mini down"));
    expect(screen.queryByRole("status")).toBeNull();

    const listed = await repositories.services.list();
    if (!listed.ok) throw new Error("no services");
    const byId = new Map(listed.value.map((s) => [s.id, s]));
    const saved: ServiceDocument[] = ["gotcha-day", "holiday-mini", "standard"]
      .map((id) => byId.get(id))
      .filter((s) => s !== undefined)
      .map((s, index) => ({ ...s, sortOrder: index + 1 }));
    await answer(Response.json(saved));
    expect(document.activeElement).toBe(button("Move Holiday mini down"));
    expect(
      allMoveButtons().map((b) => b.getAttribute("aria-disabled")),
    ).toEqual(allMoveButtons().map(() => null));
    expect(screen.getByRole("status").textContent).toBe(texts.orderSaved);
  });

  it("F-11 AC-015 a success whose answer is not a list keeps the order sent", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({}));
    await renderServices();
    await press("Move Standard up");
    expect(names()).toEqual(["Holiday mini", "Standard", "Gotcha Day"]);
    expect(screen.getByRole("status").textContent).toBe(texts.orderSaved);
    expect(document.activeElement).toBe(button("Move Standard up"));
  });

  it("F-11 AC-015 saving the order updates only the list: the page is not reloaded and other content stays", async () => {
    forwardToRoute();
    await renderServices();
    const heading = screen.getByRole("heading", { level: 1 });
    const add = screen.getByRole("link", { name: texts.add });
    await press("Move Holiday mini down");
    expect(screen.getByRole("heading", { level: 1 })).toBe(heading);
    expect(screen.getByRole("link", { name: texts.add })).toBe(add);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("F-11 AC-016 saving the order fails", () => {
  it.each([
    [
      "the route is unavailable (503)",
      () => Response.json({ error: "unavailable" }, { status: 503 }),
    ],
    [
      "the route refuses the order (400 invalid_order)",
      () =>
        Response.json(
          { error: "invalid_order", path: ["ids"] },
          { status: 400 },
        ),
    ],
    ["the network fails", () => Response.error()],
  ])(
    'F-11 AC-016 when %s, the list goes back to the stored order with "Couldn\'t save the order…" and focus on the pressed button',
    async (_case, response) => {
      fetchMock.mockResolvedValueOnce(response());
      await renderServices();
      await press("Move Standard up");
      expect(names()).toEqual(["Holiday mini", "Gotcha Day", "Standard"]);
      expect(screen.getByRole("alert").textContent).toBe(texts.orderFailed);
      expect(screen.queryByRole("status")).toBeNull();
      expect(document.activeElement).toBe(button("Move Standard up"));
      expect(
        allMoveButtons().every((b) => b.getAttribute("aria-disabled") === null),
      ).toBe(true);
      expect(await storedOrder()).toEqual([
        ["holiday-mini", 1],
        ["gotcha-day", 2],
        ["standard", 3],
      ]);
    },
  );

  it("F-11 AC-016 after a failure, the next move starts from the stored order and its success clears the message", async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({ error: "unavailable" }, { status: 503 }),
    );
    await renderServices();
    await press("Move Standard up");
    forwardToRoute();
    await press("Move Holiday mini down");
    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body))).toEqual({
      ids: ["gotcha-day", "holiday-mini", "standard"],
    });
    expect(names()).toEqual(["Gotcha Day", "Holiday mini", "Standard"]);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("status").textContent).toBe(texts.orderSaved);
  });
});
