import type { PortfolioPhotoDocument } from "@wcs/core";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { getServerSession } from "next-auth/next";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PortfolioPage from "../app/admin/(frame)/portfolio/page";
import * as orderRoute from "../app/api/admin/portfolio/order/route";
import { ORDER_URL } from "../components/admin/portfolio/portfolio-order";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";
import { storedPortfolioPhotos } from "../site/content";
import { setCatalogContent } from "./content-helpers";

// Move up / Move down on `/admin/portfolio` (F-10 screens 07, 08 and 18).

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  unstable_cache: (read: () => Promise<unknown>) => read,
}));

const texts = adminMessages.Admin.Portfolio;
const fetchMock = vi.fn<typeof fetch>();

const photo = (id: string): PortfolioPhotoDocument => ({
  id,
  type: "portfolioPhoto",
  width: 1600,
  height: 2000,
  description: { en: `Photo ${id}`, es: `Foto ${id}` },
  caption: { en: "", es: "" },
  filters: ["dogs"],
  imageVersion: `v-${id}`,
  order: 1,
  published: true,
  bestPhoto: false,
  updatedAt: "2026-12-05T10:00:00.000Z",
});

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
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  await setCatalogContent({ photos: [photo("a"), photo("b"), photo("c")] });
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function renderPortfolio() {
  const page: ReactNode = await PortfolioPage({
    searchParams: Promise.resolve({}),
  });
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      {page}
    </NextIntlClientProvider>,
  );
}

const names = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => row.querySelector("a")?.textContent);

const moveButtons = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) =>
      [...row.querySelectorAll("button")].map((b) =>
        b.getAttribute("aria-label"),
      ),
    );

const button = (name: string) => screen.getByRole("button", { name });
const allMoveButtons = () => screen.getAllByRole("button", { name: /^Move / });

async function press(name: string) {
  await act(async () => {
    fireEvent.click(button(name));
  });
}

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

const storedIds = async () =>
  ((await storedPortfolioPhotos()) ?? []).map(({ photo: p }) => p.id);

describe("F-10 AC-019 Move up and Move down", () => {
  it("F-10 AC-019 each row has Move buttons named with the photo; none above the first or below the last", async () => {
    await renderPortfolio();
    expect(
      screen
        .getAllByRole("columnheader")
        .map((header) => header.textContent)
        .at(-1),
    ).toBe(texts.columns.order);
    expect(moveButtons()).toEqual([
      ["Move photo Photo a down"],
      ["Move photo Photo b up", "Move photo Photo b down"],
      ["Move photo Photo c up"],
    ]);
    expect(button("Move photo Photo b up").textContent).toBe(texts.move.up);
  });

  it('F-10 AC-019 a press swaps the photo with its neighbour, sends the whole order, saves it, shows "Order saved…" and keeps focus on the moved button', async () => {
    forwardToRoute();
    await renderPortfolio();
    button("Move photo Photo c up").focus();
    await press("Move photo Photo c up");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(ORDER_URL);
    expect(init?.method).toBe("PUT");
    expect(JSON.parse(String(init?.body))).toEqual({ ids: ["a", "c", "b"] });
    expect(names()).toEqual(["Photo a", "Photo c", "Photo b"]);
    expect(await storedIds()).toEqual(["a", "c", "b"]);
    expect(screen.getByRole("status").textContent).toBe(texts.orderSaved);
    expect(document.activeElement).toBe(button("Move photo Photo c up"));
  });

  it("F-10 AC-019 a photo moved to an end keeps focus on its other Move button", async () => {
    forwardToRoute();
    await renderPortfolio();
    await press("Move photo Photo b up");
    expect(names()).toEqual(["Photo b", "Photo a", "Photo c"]);
    expect(document.activeElement).toBe(button("Move photo Photo b down"));
  });

  it("F-10 AC-019 every Move button is inactive while the order saves, and a second press sends nothing", async () => {
    let answer: (response: Response) => void = () => undefined;
    fetchMock.mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        answer = resolve;
      }),
    );
    await renderPortfolio();
    await press("Move photo Photo a down");
    const all = allMoveButtons();
    expect(all.map((b) => b.getAttribute("aria-disabled"))).toEqual(
      all.map(() => "true"),
    );
    expect(document.activeElement).toBe(button("Move photo Photo a down"));
    await press("Move photo Photo a down");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(async () => {
      answer(Response.json([]));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(
      allMoveButtons().every((b) => b.getAttribute("aria-disabled") === null),
    ).toBe(true);
    expect(screen.getByRole("status").textContent).toBe(texts.orderSaved);
  });

  it.each([
    [
      "the route is unavailable (503)",
      () => Response.json({ error: "unavailable" }, { status: 503 }),
    ],
    [
      "the route refuses the order (400)",
      () => Response.json({ error: "invalid_order" }, { status: 400 }),
    ],
    ["the network fails", () => Response.error()],
  ])(
    'F-10 AC-019 when %s, the stored order comes back with "Couldn\'t save the order…"',
    async (_case, response) => {
      fetchMock.mockResolvedValueOnce(response());
      await renderPortfolio();
      await press("Move photo Photo c up");
      expect(names()).toEqual(["Photo a", "Photo b", "Photo c"]);
      expect(screen.getByRole("alert").textContent).toBe(texts.orderFailed);
      expect(screen.queryByRole("status")).toBeNull();
      expect(document.activeElement).toBe(button("Move photo Photo c up"));
      expect(await storedIds()).toEqual(["a", "b", "c"]);
    },
  );
});
