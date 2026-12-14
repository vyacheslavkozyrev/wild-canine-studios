import type { PageTextDocument } from "@wcs/core";
import type { Repositories } from "@wcs/server";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { getServerSession } from "next-auth/next";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PageTextsPage from "../app/admin/(frame)/content/pages/page";
import PageTextPage, * as editorPage from "../app/admin/(frame)/content/pages/[pageId]/page";
import { MarkdownEditor } from "../components/admin/content/markdown-editor";
import { pageTextUrl } from "../components/admin/content/page-text-form";
import { UnsavedChangesProvider } from "../components/admin/form/unsaved-changes";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";
import en from "../messages/en.json";
import es from "../messages/es.json";
import { renderMarkdown } from "../site/markdown";
import { setLaunchContent } from "./content-helpers";

// The page texts list and editor (F-08 screens 11, 12).

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));

const texts = adminMessages.Admin;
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
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  repositories = await setLaunchContent();
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function renderInAdmin(page: Promise<ReactNode> | ReactNode) {
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      <UnsavedChangesProvider>{await page}</UnsavedChangesProvider>
    </NextIntlClientProvider>,
  );
}

const ABOUT: PageTextDocument = {
  id: "about",
  type: "pageText",
  body: {
    en: "# Hi, I'm Timofey\n\n- calm\n- [book](/en/booking)\n\n<script>alert(1)</script>",
    es: "# Hola\n\n[[placeholder:historia, por añadir]]",
  },
  // Late evening in Buffalo Grove on December 5.
  updatedAt: "2026-12-06T03:00:00.000Z",
};

const openEditor = (pageId: string) =>
  PageTextPage({ params: Promise.resolve({ pageId }) });
const area = (label: string) =>
  screen.getByLabelText<HTMLTextAreaElement>(label, { selector: "textarea" });
const modes = (label: string) =>
  within(screen.getByRole("group", { name: label }));
const answer = (body: unknown, status = 200) =>
  Promise.resolve(Response.json(body, { status }));

async function save() {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: texts.Form.save }));
  });
}

describe("F-08 AC-030 the page texts list", () => {
  it("F-08 AC-030 lists the texts with the page each shows on and the day each was last changed, each linking to its editor", async () => {
    await repositories.pageTexts.put(ABOUT);
    await renderInAdmin(PageTextsPage());
    screen.getByRole("heading", { level: 1, name: "Page texts" });
    const rows = screen
      .getAllByRole("row")
      .slice(1)
      .map((row) => {
        const link = row.querySelector("a");
        const cells = [...row.children].map((cell) => cell.textContent);
        return `${cells.join(" | ")} ${link?.getAttribute("href")}`;
      });
    expect(rows).toEqual([
      "Home | Home | Dec 5, 2026 /admin/content/pages/home",
      "Services notes | Services | Dec 5, 2026 /admin/content/pages/services",
      "About | About | Dec 5, 2026 /admin/content/pages/about",
      "FAQ | FAQ | Dec 5, 2026 /admin/content/pages/faq",
      "What to prepare | FAQ | Dec 5, 2026 /admin/content/pages/prepare",
      "Contact | Contact | Dec 5, 2026 /admin/content/pages/contact",
      "Client gallery | Client gallery | Dec 5, 2026 /admin/content/pages/gallery",
    ]);
  });

  it.each(["unknown", "About", "policies"])(
    "F-08 AC-030 /admin/content/pages/%s answers 404",
    async (pageId) => {
      await expect(openEditor(pageId)).rejects.toMatchObject({
        digest: "NEXT_HTTP_ERROR_FALLBACK;404",
      });
    },
  );
});

describe("F-08 AC-031 the page text editor", () => {
  it("F-08 AC-031 shows the stored English and Spanish Markdown, each with Write and Preview", async () => {
    await repositories.pageTexts.put(ABOUT);
    await renderInAdmin(openEditor("about"));
    screen.getByRole("heading", { level: 1, name: "About" });
    expect(area("English").value).toBe(ABOUT.body.en);
    expect(area("Spanish").value).toBe(ABOUT.body.es);
    for (const label of ["English", "Spanish"]) {
      const write = modes(label).getByRole("button", { name: "Write" });
      expect(write.getAttribute("aria-pressed")).toBe("true");
      modes(label).getByRole("button", { name: "Preview" });
    }
    const metadata = await editorPage.generateMetadata({
      params: Promise.resolve({ pageId: "about" }),
    });
    expect(metadata.title).toBe("About — Admin — Wild Canine Studios");
  });

  it("F-08 AC-031 the preview is the public renderer's HTML with the language's placeholder tag, no raw HTML", async () => {
    await repositories.pageTexts.put(ABOUT);
    await renderInAdmin(openEditor("about"));
    for (const [label, language, tag] of [
      ["English", "en", en.Prose.placeholderTag],
      ["Spanish", "es", es.Prose.placeholderTag],
    ] as const) {
      fireEvent.click(modes(label).getByRole("button", { name: "Preview" }));
      expect(area(label).hidden).toBe(true);
      const preview = document.querySelector(`div[lang="${language}"]`);
      expect(preview?.innerHTML).toBe(
        renderMarkdown(ABOUT.body[language], { placeholderTag: tag }),
      );
    }
    expect(texts.Markdown.placeholderTag).toEqual({
      en: en.Prose.placeholderTag,
      es: es.Prose.placeholderTag,
    });
    const english = document.querySelector('div[lang="en"]');
    expect(english?.querySelector("h1")?.textContent).toBe("Hi, I'm Timofey");
    expect(document.querySelector("script")).toBeNull();
    fireEvent.click(modes("English").getByRole("button", { name: "Write" }));
    expect(area("English").hidden).toBe(false);
    expect(document.querySelector('div[lang="en"]')).toBeNull();
  });

  it("F-08 AC-031 a text the public renderer refuses shows why instead of a preview", async () => {
    await renderInAdmin(
      <MarkdownEditor
        field="body.en"
        label="English"
        language="en"
        value="Call [phone]"
        onChange={() => undefined}
      />,
    );
    fireEvent.click(modes("English").getByRole("button", { name: "Preview" }));
    expect(screen.getByRole("alert").textContent).toBe(
      texts.Markdown.previewFailed,
    );
  });
});

describe("F-08 AC-032 saving a page text", () => {
  it("F-08 AC-032 sends both texts to the page's admin route and shows the saved message", async () => {
    await renderInAdmin(openEditor("about"));
    fireEvent.change(area("English"), { target: { value: "# New" } });
    fetchMock.mockReturnValue(
      answer({ ...ABOUT, body: { en: "# New", es: "# Nuevo" } }),
    );
    await save();
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(pageTextUrl("about"));
    expect(init?.method).toBe("PUT");
    expect(JSON.parse(String(init?.body))).toMatchObject({
      body: { en: "# New" },
    });
    expect(screen.getByRole("status").textContent).toBe(texts.Form.saved);
    expect(area("Spanish").value).toBe("# Nuevo");
  });

  it("F-08 AC-032 an empty text is refused under its area, which opens in Write with focus; the typed values stay", async () => {
    await renderInAdmin(openEditor("about"));
    fireEvent.change(area("Spanish"), { target: { value: "  " } });
    fireEvent.click(modes("Spanish").getByRole("button", { name: "Preview" }));
    fetchMock.mockReturnValue(
      answer({ error: "required", path: ["body", "es"] }, 400),
    );
    await save();
    const spanish = area("Spanish");
    expect(spanish.hidden).toBe(false);
    expect(spanish.getAttribute("aria-invalid")).toBe("true");
    const message = document.getElementById(
      spanish.getAttribute("aria-describedby") ?? "",
    );
    expect(message?.textContent).toBe(texts.Errors.required);
    expect(document.activeElement).toBe(spanish);
    expect(spanish.value).toBe("  ");
    expect(screen.getByRole("alert").textContent).toBe(
      "Please fix 1 field: Spanish.",
    );
  });

  it('F-08 AC-032 an unavailable store shows "Couldn\'t save" (AC-029)', async () => {
    await renderInAdmin(openEditor("contact"));
    fireEvent.change(area("English"), { target: { value: "Write to me." } });
    fetchMock.mockReturnValue(answer({ error: "unavailable" }, 503));
    await save();
    expect(screen.getByRole("alert").textContent).toBe(texts.Form.failed);
    expect(area("English").value).toBe("Write to me.");
  });
});

describe("F-08 AC-050 leaving the page text editor", () => {
  it("F-08 AC-050 asks before the Back link leaves unsaved edits, not when clean", async () => {
    await renderInAdmin(openEditor("faq"));
    const back = screen.getByRole("link", { name: texts.PageTexts.editorBack });
    expect(back.getAttribute("href")).toBe("/admin/content/pages");
    fireEvent.click(back);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    fireEvent.change(area("English"), { target: { value: "Changed" } });
    fireEvent.click(back);
    expect(screen.getByRole("alertdialog").textContent).toContain(
      texts.Unsaved.title,
    );
  });
});
