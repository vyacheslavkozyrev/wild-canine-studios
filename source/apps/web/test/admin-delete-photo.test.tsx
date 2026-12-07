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
import EditPhotoPage from "../app/admin/(frame)/portfolio/[id]/page";
import { UnsavedChangesProvider } from "../components/admin/form/unsaved-changes";
import { PORTFOLIO_URL } from "../components/admin/portfolio/photo-form";
import { DELETED_PATH } from "../components/admin/portfolio/portfolio-paths";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";
import { setCatalogContent } from "./content-helpers";

// Deleting a photo from its page (F-10 screen 17) and the list that says so.

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
const push = vi.fn();
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push, refresh: vi.fn() }),
}));

const texts = adminMessages.Admin;
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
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
  push.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const photo = (
  values: Partial<PortfolioPhotoDocument> = {},
): PortfolioPhotoDocument => ({
  id: "husky",
  type: "portfolioPhoto",
  width: 1600,
  height: 2048,
  description: { en: "A husky with blue eyes", es: "Un husky de ojos azules" },
  caption: { en: "Autumn light", es: "Luz de otoño" },
  filters: ["dogs", "holiday"],
  imageVersion: "v-husky",
  order: 1,
  published: true,
  bestPhoto: false,
  updatedAt: "2026-12-05T10:00:00.000Z",
  ...values,
});

async function renderEdit(
  stored: PortfolioPhotoDocument = photo(),
  query: Record<string, string> = {},
  id = stored.id,
) {
  await setCatalogContent({ photos: [stored] });
  const page: ReactNode = await EditPhotoPage({
    params: Promise.resolve({ id }),
    searchParams: Promise.resolve(query),
  });
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      <UnsavedChangesProvider>{page}</UnsavedChangesProvider>
    </NextIntlClientProvider>,
  );
}

const answer = (body: unknown, status = 200) =>
  Promise.resolve(Response.json(body, { status }));
const field = (name: string) => screen.getByLabelText(new RegExp(`^${name}`));
const open = () =>
  fireEvent.click(
    screen.getByRole("button", { name: texts.Portfolio.delete.button }),
  );
const confirm = () =>
  act(async () => {
    fireEvent.click(
      screen.getByRole("button", { name: texts.Portfolio.delete.confirm }),
    );
  });

describe("F-10 AC-029 delete a photo", () => {
  it("F-10 AC-029 Delete photo sits beside Back, before Save, and opens the confirmation with focus on Keep", async () => {
    await renderEdit();
    const buttons = [
      screen.getByRole("link", { name: texts.Portfolio.form.back }),
      screen.getByRole("button", { name: texts.Portfolio.delete.button }),
      screen.getByRole("button", { name: texts.Form.save }),
    ];
    expect(
      buttons.every(
        (node, index) =>
          index === 0 ||
          buttons[index - 1]?.compareDocumentPosition(node) ===
            Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    open();
    const dialog = screen.getByRole("alertdialog");
    expect(dialog.textContent).toContain(texts.Portfolio.delete.title);
    expect(dialog.textContent).toContain(texts.Portfolio.delete.text);
    const described = dialog.getAttribute("aria-describedby") ?? "";
    expect(document.getElementById(described)?.textContent).toBe(
      texts.Portfolio.delete.text,
    );
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: texts.Portfolio.delete.keep }),
    );
  });

  it("F-10 AC-029 Escape and Keep leave the photo and call nothing", async () => {
    await renderEdit();
    open();
    fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Escape" });
    expect(screen.queryByRole("alertdialog")).toBeNull();
    open();
    fireEvent.click(
      screen.getByRole("button", { name: texts.Portfolio.delete.keep }),
    );
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it("F-10 AC-029 Delete calls DELETE on the photo's route and opens the list, even with unsaved edits", async () => {
    await renderEdit();
    fireEvent.change(field("Caption — English"), {
      target: { value: "Typed" },
    });
    fetchMock.mockReturnValue(answer({ deleted: true }));
    open();
    await confirm();
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(`${PORTFOLIO_URL}/husky`);
    expect(init?.method).toBe("DELETE");
    expect(push).toHaveBeenCalledWith(DELETED_PATH);
    expect(screen.queryByText(texts.Portfolio.delete.failed)).toBeNull();
  });

  it("F-10 AC-029 the list says the photo was deleted after ?deleted=1, and not otherwise", async () => {
    await setCatalogContent({ photos: [photo()] });
    expect(DELETED_PATH).toBe("/admin/portfolio?deleted=1");
    const shown = async (query: Record<string, string>) => {
      const page: ReactNode = await PortfolioPage({
        searchParams: Promise.resolve(query),
      });
      render(
        <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
          {page}
        </NextIntlClientProvider>,
      );
    };
    await shown({});
    expect(screen.queryByText(texts.Portfolio.delete.done)).toBeNull();
    cleanup();
    await shown({ deleted: "1" });
    expect(screen.getByRole("status").textContent).toBe(
      texts.Portfolio.delete.done,
    );
  });
});

describe("F-10 AC-030 a failed delete", () => {
  it.each([
    ["a server error", () => answer({ error: "unavailable" }, 500)],
    ["a network failure", () => Promise.reject(new TypeError("offline"))],
  ])(
    'F-10 AC-030 %s shows "Couldn\'t delete" and changes nothing',
    async (_n, reply) => {
      await renderEdit();
      fetchMock.mockImplementation(reply);
      open();
      await confirm();
      expect(screen.getByRole("alert").textContent).toBe(
        texts.Portfolio.delete.failed,
      );
      expect(push).not.toHaveBeenCalled();
      expect(screen.getByRole("alertdialog")).toBeTruthy();
      fireEvent.click(
        screen.getByRole("button", { name: texts.Portfolio.delete.keep }),
      );
      expect(screen.queryByRole("alertdialog")).toBeNull();
      expect((field("Caption — English") as HTMLInputElement).value).toBe(
        "Autumn light",
      );
    },
  );
});
