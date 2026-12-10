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
import EditPhotoPage, * as editPage from "../app/admin/(frame)/portfolio/[id]/page";
import { UnsavedChangesProvider } from "../components/admin/form/unsaved-changes";
import { PhotoDetails } from "../components/admin/portfolio/photo-details";
import { PORTFOLIO_URL } from "../components/admin/portfolio/photo-form";
import {
  ADDED_QUERY,
  addedPhotoPath,
} from "../components/admin/portfolio/portfolio-paths";
import { ADMIN_LOCALE, adminMessages, adminTranslator } from "../i18n/admin";
import { setContentRepositories } from "../site/content";
import {
  failingRead,
  setCatalogContent,
  setLaunchContent,
} from "./content-helpers";

// Editing a photo at `/admin/portfolio/<id>` (F-10 screens 15 and 16).

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

const texts = adminMessages.Admin;
const t = adminTranslator();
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

const field = (name: string) => screen.getByLabelText(new RegExp(`^${name}`));
const save = () =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name: texts.Form.save }));
  });
const answer = (body: unknown, status = 200) =>
  Promise.resolve(Response.json(body, { status }));

describe("F-10 AC-025 the edit page", () => {
  it("F-10 AC-025 shows the web-size preview from the admin image route, the source, the stored size and the filled form without a file field", async () => {
    await renderEdit();
    expect(editPage.metadata.title).toBe(
      t("Metadata.title", { page: texts.Portfolio.edit }),
    );
    expect(
      screen.getByRole("heading", { level: 1, name: texts.Portfolio.edit }),
    ).toBeDefined();
    const src = screen
      .getByAltText("A husky with blue eyes")
      .getAttribute("src");
    expect(new URL(src ?? "", "http://x").searchParams.get("url") ?? src).toBe(
      "/api/admin/portfolio/husky/image/web?v=v-husky",
    );
    expect(screen.getByText(texts.Portfolio.source.direct)).toBeDefined();
    expect(
      screen.getByText("Web size 1600 × 2048 px. Only this copy is stored."),
    ).toBeDefined();
    expect(screen.getByText(texts.Portfolio.details.replace)).toBeDefined();
    expect(screen.queryByLabelText(/^Photo$/)).toBeNull();
    expect((field("Description — English") as HTMLTextAreaElement).value).toBe(
      "A husky with blue eyes",
    );
    expect((field("Caption — Spanish") as HTMLInputElement).value).toBe(
      "Luz de otoño",
    );
    const checked = (name: string) =>
      (screen.getByRole("checkbox", { name }) as HTMLInputElement).checked;
    expect(checked("Dogs")).toBe(true);
    expect(checked("Holiday")).toBe(true);
    expect(checked("Pets with People")).toBe(false);
    expect(checked(texts.Portfolio.form.published)).toBe(true);
    expect(screen.queryByText(texts.Portfolio.addedPublished)).toBeNull();
  });

  it.each([
    ["private", "Release: Private"],
    ["full_promotion", "Release: Full promotion"],
  ] as const)(
    "F-10 AC-025 a session photo shows its %s release choice",
    (choice, shown) => {
      render(
        <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
          <PhotoDetails
            entry={{
              photo: photo(),
              source: {
                kind: "session",
                release: { choice, partnerSharing: { share: false } },
              },
            }}
          />
        </NextIntlClientProvider>,
      );
      expect(screen.getByText(texts.Portfolio.source.session)).toBeDefined();
      expect(screen.getByText(shown)).toBeDefined();
    },
  );

  it("F-10 AC-025 the details block shows the admin texts with no provider (it is a server component)", () => {
    // `useTranslations` on the server reads the public messages, so labels
    // would show as raw keys; the block must translate with adminTranslator().
    render(
      <PhotoDetails entry={{ photo: photo(), source: { kind: "direct" } }} />,
    );
    expect(screen.getByText(texts.Portfolio.details.photo)).toBeDefined();
    expect(screen.getByText(texts.Portfolio.details.source)).toBeDefined();
    expect(screen.getByText(texts.Portfolio.source.direct)).toBeDefined();
    expect(screen.queryByText(/^Admin\.Portfolio/)).toBeNull();
  });

  it("F-10 AC-025 an unknown id answers 404", async () => {
    await expect(renderEdit(photo(), {}, "nobody")).rejects.toMatchObject({
      digest: expect.stringContaining("404"),
    });
  });

  it("F-10 AC-025 a photo that can't be read shows the unavailable message", async () => {
    await setLaunchContent();
    await setCatalogContent({ photos: [photo()] });
    const repositories = await setLaunchContent();
    setContentRepositories({
      ...repositories,
      ...failingRead("portfolioPhotos", "unavailable"),
    });
    render(
      <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
        {await EditPhotoPage({
          params: Promise.resolve({ id: "husky" }),
          searchParams: Promise.resolve({}),
        })}
      </NextIntlClientProvider>,
    );
    expect(screen.getByText(texts.Portfolio.unavailable)).toBeDefined();
  });

  it("F-31 AC-012 shows a message and no form when the filter list cannot be read", async () => {
    const repositories = await setLaunchContent();
    const failed = () =>
      Promise.resolve({
        ok: false as const,
        error: {
          code: "unavailable" as const,
          documentType: "portfolioFilters" as const,
        },
      });
    setContentRepositories({
      ...repositories,
      portfolioFilters: { get: failed, put: failed },
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
        {await EditPhotoPage({
          params: Promise.resolve({ id: "husky" }),
          searchParams: Promise.resolve({}),
        })}
      </NextIntlClientProvider>,
    );
    expect(screen.getByText(texts.Portfolio.unavailable)).toBeDefined();
    expect(screen.queryByRole("checkbox")).toBeNull();
  });
});

describe("F-10 AC-022 the page right after adding", () => {
  it("F-10 AC-022 the add form's address carries ?added=1", () => {
    expect(addedPhotoPath("husky")).toBe(
      `/admin/portfolio/husky?${ADDED_QUERY}=1`,
    );
  });

  it("F-10 AC-022 a published photo says the site shows it now", async () => {
    await renderEdit(photo(), { [ADDED_QUERY]: "1" });
    expect(screen.getByRole("status").textContent).toBe(
      texts.Portfolio.addedPublished,
    );
  });

  it("F-10 AC-022 an unpublished photo says it is not published yet", async () => {
    await renderEdit(photo({ published: false }), { [ADDED_QUERY]: "1" });
    expect(screen.getByRole("status").textContent).toBe(
      texts.Portfolio.addedUnpublished,
    );
  });
});

describe("F-10 AC-026 saving", () => {
  it("F-10 AC-026 saves the five fields as JSON to the photo's route and shows the saved band", async () => {
    await renderEdit();
    fetchMock.mockReturnValue(
      answer(photo({ caption: { en: "New", es: "" } })),
    );
    fireEvent.change(field("Caption — English"), { target: { value: "New" } });
    await save();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(`${PORTFOLIO_URL}/husky`);
    expect(init?.method).toBe("PUT");
    expect(JSON.parse(String(init?.body))).toEqual({
      description: {
        en: "A husky with blue eyes",
        es: "Un husky de ojos azules",
      },
      caption: { en: "New", es: "Luz de otoño" },
      filters: ["dogs", "holiday"],
      published: true,
      bestPhoto: false,
    });
    expect(screen.getByRole("status").textContent).toBe(texts.Form.saved);
  });

  it("F-10 AC-026 a missing description is refused before anything is sent", async () => {
    await renderEdit();
    fireEvent.change(field("Description — English"), { target: { value: "" } });
    await save();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(
      screen.getAllByText(texts.Portfolio.form.missing.descriptionEn).length,
    ).toBeGreaterThan(0);
  });
});

describe("F-10 AC-027 a failed save", () => {
  it('F-10 AC-027 shows "Couldn\'t save" above the buttons and keeps the typed values', async () => {
    await renderEdit();
    fetchMock.mockReturnValue(answer({ error: "unavailable" }, 500));
    fireEvent.change(field("Caption — English"), { target: { value: "New" } });
    await save();
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toBe(texts.Form.failed);
    const submit = screen.getByRole("button", { name: texts.Form.save });
    expect(
      alert.compareDocumentPosition(submit) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect((field("Caption — English") as HTMLInputElement).value).toBe("New");
    expect(screen.queryByText(texts.Form.saved)).toBeNull();
  });
});

describe("F-10 AC-028 the best-photo note", () => {
  it("F-10 AC-028 shows the note while the photo is unpublished and Best photo is ticked", async () => {
    await renderEdit(photo({ published: false, bestPhoto: true }));
    expect(screen.getByText(texts.Portfolio.form.bestNote)).toBeDefined();
    fireEvent.click(
      screen.getByRole("checkbox", { name: texts.Portfolio.form.published }),
    );
    expect(screen.queryByText(texts.Portfolio.form.bestNote)).toBeNull();
  });

  it("F-10 AC-028 shows no note for a published best photo or an unpublished one that is not best", async () => {
    await renderEdit(photo({ bestPhoto: true }));
    expect(screen.queryByText(texts.Portfolio.form.bestNote)).toBeNull();
    cleanup();
    await renderEdit(photo({ published: false }));
    expect(screen.queryByText(texts.Portfolio.form.bestNote)).toBeNull();
  });
});

describe("F-10 AC-038 the leave prompt in the edit form", () => {
  it("F-10 AC-038 asks before the back link leaves with edits; Stay keeps the values, and a saved form asks nothing", async () => {
    await renderEdit();
    fireEvent.change(field("Caption — English"), {
      target: { value: "Typed" },
    });
    fireEvent.click(
      screen.getByRole("link", { name: texts.Portfolio.form.back }),
    );
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Stay" }));
    expect((field("Caption — English") as HTMLInputElement).value).toBe(
      "Typed",
    );
    fetchMock.mockReturnValue(
      answer(photo({ caption: { en: "Typed", es: "Luz de otoño" } })),
    );
    await save();
    const saved = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(saved);
    expect(saved.defaultPrevented).toBe(false);
  });

  it("F-10 AC-038 the tab's own prompt follows unsaved edits", async () => {
    await renderEdit();
    const clean = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(clean);
    expect(clean.defaultPrevented).toBe(false);
    fireEvent.change(field("Caption — English"), {
      target: { value: "Typed" },
    });
    const dirty = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(dirty);
    expect(dirty.defaultPrevented).toBe(true);
  });
});
