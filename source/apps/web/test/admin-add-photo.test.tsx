import { readFileSync } from "node:fs";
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
import NewPhotoPage from "../app/admin/(frame)/portfolio/new/page";
import { UnsavedChangesProvider } from "../components/admin/form/unsaved-changes";
import { PORTFOLIO_URL } from "../components/admin/portfolio/photo-form";
import { addedPhotoPath } from "../components/admin/portfolio/portfolio-paths";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";
import { setContentRepositories } from "../site/content";
import { setLaunchContent } from "./content-helpers";

// Adding a photo at `/admin/portfolio/new` (F-10 screens 11 to 14 and 19).

const { push } = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push, refresh: vi.fn() }),
}));

const form = adminMessages.Admin.Portfolio.form;
const fetchMock = vi.fn<typeof fetch>();

beforeEach(async () => {
  await setLaunchContent();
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
  push.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function renderNew() {
  const page: ReactNode = await NewPhotoPage();
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      <UnsavedChangesProvider>{page}</UnsavedChangesProvider>
    </NextIntlClientProvider>,
  );
}

const field = (name: string) => screen.getByLabelText(new RegExp(`^${name}`));
const type = (name: string, value: string) =>
  fireEvent.change(field(name), { target: { value } });
const choose = (name: string) =>
  fireEvent.click(screen.getByRole("checkbox", { name }));
const chooseFile = (
  file = new File(["x"], "beagle.jpg", { type: "image/jpeg" }),
) => fireEvent.change(field("Photo"), { target: { files: [file] } });
const submit = () =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name: form.create }));
  });

function fillIn() {
  chooseFile();
  type("Description — English", "A beagle by a fireplace");
  type("Description — Spanish", "Un beagle junto a una chimenea");
  type("Caption — English", "Holiday fireplace");
  choose("Dogs");
  choose("Holiday");
}

const stored = (published: boolean): PortfolioPhotoDocument => ({
  id: "new-id",
  type: "portfolioPhoto",
  width: 1600,
  height: 2000,
  description: { en: "A beagle by a fireplace", es: "Un beagle" },
  caption: { en: "", es: "" },
  filters: ["dogs"],
  imageVersion: "v1",
  order: 1,
  published,
  bestPhoto: false,
  updatedAt: "2026-12-07T10:00:00.000Z",
});

const answer = (body: unknown, status = 200) =>
  Promise.resolve(Response.json(body, { status }));

describe("F-10 AC-021 the add form", () => {
  it("F-10 AC-021 shows the file field with its rules, labelled texts, four filters, and Published and Best photo unticked", async () => {
    await renderNew();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "Add a photo",
    );
    const file = field("Photo") as HTMLInputElement;
    expect(file.type).toBe("file");
    expect(screen.getByText(form.fileRules)).toBeTruthy();
    expect(screen.getByText(form.fileNote)).toBeTruthy();
    for (const label of [
      "Description — English",
      "Description — Spanish",
      "Caption — English",
      "Caption — Spanish",
    ]) {
      expect(field(label)).toBeTruthy();
    }
    expect(screen.getByText(form.descriptionNote)).toBeTruthy();
    expect(screen.getAllByText(/\(optional\)/)).toHaveLength(2);
    const boxes = screen.getAllByRole("checkbox") as HTMLInputElement[];
    expect(boxes.map((box) => box.labels?.[0]?.textContent)).toEqual([
      "Dogs",
      "Pets with People",
      "Holiday",
      "Gotcha Day",
      form.published,
      form.bestPhoto,
    ]);
    expect(boxes.some((box) => box.checked)).toBe(false);
  });
});

describe("F-31 AC-012 the filter checkboxes", () => {
  it("F-31 AC-012 shows one checkbox per filter of the stored list, in its order, by English name", async () => {
    const launch = await setLaunchContent();
    const stored = await launch.portfolioFilters.get();
    if (!stored.ok || stored.value === null) throw new Error("no filter list");
    const [first, second, ...rest] = stored.value.filters;
    if (first === undefined || second === undefined) throw new Error("short");
    await launch.portfolioFilters.put({
      ...stored.value,
      filters: [
        second,
        { key: "puppies", name: { en: "Puppies", es: "Cachorros" } },
        first,
        ...rest,
      ],
    });
    await renderNew();
    const names = screen
      .getAllByRole("checkbox")
      .map((box) => (box as HTMLInputElement).labels?.[0]?.textContent);
    expect(names.slice(0, 3)).toEqual([
      second.name.en,
      "Puppies",
      first.name.en,
    ]);
    expect(names.slice(-2)).toEqual([form.published, form.bestPhoto]);
  });

  it("F-31 AC-012 shows a message and no form when the list cannot be read", async () => {
    const launch = await setLaunchContent();
    const failed = () =>
      Promise.resolve({
        ok: false as const,
        error: {
          code: "unavailable" as const,
          documentType: "portfolioFilters" as const,
        },
      });
    setContentRepositories({
      ...launch,
      portfolioFilters: { get: failed, put: failed },
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    await renderNew();
    expect(
      screen.getByText(adminMessages.Admin.PortfolioFilters.unavailable),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: form.create })).toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("F-31 AC-012 shows Choose at least one filter when the route refuses an unknown key, and keeps the typed values", async () => {
    await renderNew();
    fillIn();
    fetchMock.mockReturnValueOnce(
      answer({ error: "filters_unknown", path: ["filters"] }, 400),
    );
    await submit();
    expect(screen.getByText(form.missing.filters)).toBeTruthy();
    expect((field("Description — English") as HTMLTextAreaElement).value).toBe(
      "A beagle by a fireplace",
    );
    expect(
      (screen.getByRole("checkbox", { name: "Dogs" }) as HTMLInputElement)
        .checked,
    ).toBe(true);
  });
});

describe("F-10 AC-021 the file field", () => {
  it("F-10 AC-021 shows our own Choose photo button and the chosen file's name", async () => {
    await renderNew();
    expect(screen.getByText(form.choosePhoto)).toBeTruthy();
    expect(screen.getByText(form.noFile)).toBeTruthy();
    chooseFile();
    expect(screen.getByText("beagle.jpg")).toBeTruthy();
    expect(screen.queryByText(form.noFile)).toBeNull();
  });
});

describe("F-10 AC-022 adding", () => {
  it("F-10 AC-022 posts the file and the fields as multipart, shows Uploading… while it runs and opens the photo's page", async () => {
    await renderNew();
    fillIn();
    let finish: (response: Response) => void = () => {};
    fetchMock.mockReturnValue(
      new Promise<Response>((resolve) => {
        finish = resolve;
      }),
    );
    await submit();
    const button = screen.getByRole("button", {
      name: form.uploading,
    }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(PORTFOLIO_URL);
    expect(init?.method).toBe("POST");
    const body = init?.body as FormData;
    expect((body.get("file") as File).name).toBe("beagle.jpg");
    expect(JSON.parse(String(body.get("fields")))).toEqual({
      description: {
        en: "A beagle by a fireplace",
        es: "Un beagle junto a una chimenea",
      },
      caption: { en: "Holiday fireplace", es: "" },
      filters: ["dogs", "holiday"],
      published: false,
      bestPhoto: false,
    });
    expect(init?.headers).toBeUndefined();
    await act(async () => {
      finish(Response.json(stored(false)));
    });
    expect(push).toHaveBeenCalledWith(addedPhotoPath("new-id"));
    expect(addedPhotoPath("new-id")).toBe("/admin/portfolio/new-id?added=1");
  });
});

describe("F-10 AC-023 refusals", () => {
  it("F-10 AC-023 an empty form shows each missing value next to its field, focuses the first and sends nothing", async () => {
    await renderNew();
    type("Description — English", "A beagle");
    await submit();
    expect(fetchMock).not.toHaveBeenCalled();
    const file = field("Photo");
    expect(file.getAttribute("aria-invalid")).toBe("true");
    expect(file.getAttribute("aria-describedby")).toContain("-error");
    expect(screen.getByText(form.missing.file)).toBeTruthy();
    expect(screen.getByText(form.missing.descriptionEs)).toBeTruthy();
    expect(screen.getByText(form.missing.filters)).toBeTruthy();
    expect(document.activeElement).toBe(file);
    expect((field("Description — English") as HTMLTextAreaElement).value).toBe(
      "A beagle",
    );
  });

  it.each([
    ["unsupported_type", form.fileRefused.unsupported_type],
    ["too_large", form.fileRefused.too_large],
    ["too_small", form.fileRefused.too_small],
    ["invalid_image", form.fileRefused.invalid_image],
  ])(
    "F-10 AC-023 a refused file (%s) shows its message by the file field and keeps the typed texts",
    async (code, message) => {
      await renderNew();
      fillIn();
      fetchMock.mockReturnValue(answer({ error: code, path: ["file"] }, 400));
      await submit();
      expect(screen.getByText(message)).toBeTruthy();
      expect(field("Photo").getAttribute("aria-invalid")).toBe("true");
      expect(document.activeElement).toBe(field("Photo"));
      expect(
        (field("Description — English") as HTMLTextAreaElement).value,
      ).toBe("A beagle by a fireplace");
      expect(
        (screen.getByRole("checkbox", { name: "Holiday" }) as HTMLInputElement)
          .checked,
      ).toBe(true);
    },
  );

  it("F-10 AC-023 a body over the limit (413) is the file's message", async () => {
    await renderNew();
    fillIn();
    fetchMock.mockReturnValue(answer({ error: "too_large" }, 413));
    await submit();
    expect(screen.getByText(form.fileRefused.too_large)).toBeTruthy();
  });

  it("F-10 AC-023 a description or filters refused by the route is shown by its field", async () => {
    await renderNew();
    fillIn();
    fetchMock.mockReturnValueOnce(
      answer({ error: "invalid_text", path: ["description", "es"] }, 400),
    );
    await submit();
    expect(screen.getByText(form.missing.descriptionEs)).toBeTruthy();
    expect(document.activeElement).toBe(field("Description — Spanish"));
    fetchMock.mockReturnValueOnce(
      answer({ error: "required", path: ["filters"] }, 400),
    );
    await submit();
    expect(screen.getByText(form.missing.filters)).toBeTruthy();
  });
});

describe("F-10 AC-024 failures", () => {
  it("F-10 AC-024 shows Couldn't save above the button and keeps the typed texts", async () => {
    await renderNew();
    fillIn();
    fetchMock.mockReturnValue(answer({ error: "unavailable" }, 503));
    await submit();
    expect(screen.getByRole("alert").textContent).toBe(
      adminMessages.Admin.Form.failed,
    );
    expect((field("Description — Spanish") as HTMLTextAreaElement).value).toBe(
      "Un beagle junto a una chimenea",
    );
    expect(push).not.toHaveBeenCalled();
  });

  it("F-10 AC-024 a network failure shows Couldn't save", async () => {
    await renderNew();
    fillIn();
    fetchMock.mockRejectedValue(new TypeError("network"));
    await submit();
    expect(screen.getByRole("alert").textContent).toBe(
      adminMessages.Admin.Form.failed,
    );
  });
});

describe("F-10 AC-038 the leave prompt", () => {
  it("F-10 AC-038 asks before a link leaves with typed edits; Stay keeps the values, Leave goes on", async () => {
    await renderNew();
    type("Caption — English", "Typed");
    fireEvent.click(screen.getByRole("link", { name: form.back }));
    const dialog = screen.getByRole("alertdialog");
    expect(dialog).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Stay" }));
    expect((field("Caption — English") as HTMLInputElement).value).toBe(
      "Typed",
    );
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("F-10 AC-038 asks nothing with no edits, and the tab's own prompt follows the edits", async () => {
    await renderNew();
    const clean = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(clean);
    expect(clean.defaultPrevented).toBe(false);
    chooseFile();
    const dirty = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(dirty);
    expect(dirty.defaultPrevented).toBe(true);
  });
});

describe("F-10 AC-021 the form's description field has its own style", () => {
  it("does not reuse the list's `.description` class (a clash broke the layout)", () => {
    const form = readFileSync(
      "components/admin/portfolio/photo-form.tsx",
      "utf8",
    );
    expect(form).toContain("styles.descriptionInput");
    expect(form).not.toMatch(/styles\.description\b(?!Input)/);
  });
});
