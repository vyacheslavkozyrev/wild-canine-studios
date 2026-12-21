import type { PolicyVersionDocument } from "@wcs/core";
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
import PolicyVersionPage from "../app/admin/(frame)/content/policies/[policyId]/[version]/page";
import { policyVersionUrl } from "../components/admin/content/draft-editor";
import { UnsavedChangesProvider } from "../components/admin/form/unsaved-changes";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";
import { setLaunchContent } from "./content-helpers";

// The policy draft editor and the read-only versions (F-08 screens 16, 19, 20).

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
// The editor's discard and publish steps navigate (tested in admin-publish).
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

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

const openVersion = (policyId: string, version: string) =>
  PolicyVersionPage({ params: Promise.resolve({ policyId, version }) });

/** A draft v0.2 of the privacy policy, copying v0.1. */
async function privacyDraft(): Promise<PolicyVersionDocument> {
  const published = await repositories.policyVersions.get("privacy", "v0.1");
  if (!published.ok || published.value === null) throw new Error("no seed");
  const { title, body } = published.value;
  const input = { policyId: "privacy", version: "v0.2", title, body } as const;
  const draft = await repositories.policyVersions.createDraft(
    { ...input, legalReview: "pending" },
    "2026-12-06T18:00:00.000Z",
  );
  if (!draft.ok) throw new Error("no draft");
  return draft.value;
}

const field = (label: string) =>
  screen.getByLabelText<HTMLInputElement | HTMLTextAreaElement>(label, {
    selector: "input, textarea",
  });
const save = () =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name: texts.Form.save }));
  });
const tags = () =>
  [...document.querySelectorAll("h1 ~ span")].map((tag) => tag.textContent);

describe("F-08 AC-035 the draft editor", () => {
  it("F-08 AC-035 a draft opens with its version, the titles and Markdown bodies in both languages, Save, Discard draft and Publish…", async () => {
    const draft = await privacyDraft();
    await renderInAdmin(openVersion("privacy", "v0.2"));
    screen.getByRole("heading", { level: 1, name: "Privacy policy v0.2" });
    expect(tags()).toEqual([texts.Policies.draft]);
    const crumb = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(crumb.querySelector('[aria-current="page"]')?.textContent).toBe(
      "v0.2",
    );
    for (const language of ["en", "es"] as const) {
      screen.getByRole("heading", {
        level: 2,
        name: texts.Policies.languages[language],
      });
      expect(field(texts.Policies.fields.title[language]).value).toBe(
        draft.title[language],
      );
      const body = texts.Policies.fields.body[language];
      expect(field(body).tagName).toBe("TEXTAREA");
      expect(field(body).value).toBe(draft.body[language]);
      const modes = within(screen.getByRole("group", { name: body }));
      modes.getByRole("button", { name: texts.Markdown.write });
      modes.getByRole("button", { name: texts.Markdown.preview });
    }
    for (const name of ["discard", "publish"] as const) {
      screen.getByRole("button", { name: texts.Policies[name] });
    }
    expect(screen.queryByText(texts.Policies.readOnly)).toBeNull();
  });

  it("F-08 AC-035 Save sends the edited texts with the draft's legal review to editPolicyDraft's route and says it is saved", async () => {
    const draft = await privacyDraft();
    fetchMock.mockImplementation(async (_url, init) =>
      Response.json({ ...draft, ...JSON.parse(String(init?.body)) }),
    );
    await renderInAdmin(openVersion("privacy", "v0.2"));
    fireEvent.change(field(texts.Policies.fields.title.es), {
      target: { value: "Privacidad" },
    });
    fireEvent.change(field(texts.Policies.fields.body.en), {
      target: { value: "## New" },
    });
    await save();
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(policyVersionUrl(draft));
    expect(url).toBe("/api/admin/content/policies/privacy/v0.2");
    expect(init?.method).toBe("PUT");
    expect(JSON.parse(String(init?.body))).toEqual({
      legalReview: "pending",
      title: { en: draft.title.en, es: "Privacidad" },
      body: { en: "## New", es: draft.body.es },
    });
    expect(screen.getByRole("status").textContent).toBe(texts.Form.saved);
  });

  it.each([
    ["title", "es"],
    ["body", "en"],
  ] as const)(
    "F-08 AC-035 an empty %s in %s is refused under its field, keeping the typed values",
    async (part, language) => {
      await privacyDraft();
      fetchMock.mockResolvedValue(
        Response.json(
          { error: "required", path: [part, language] },
          { status: 400 },
        ),
      );
      await renderInAdmin(openVersion("privacy", "v0.2"));
      const label = texts.Policies.fields[part][language];
      const refused = field(label);
      fireEvent.change(refused, { target: { value: "" } });
      await save();
      expect(refused.getAttribute("aria-invalid")).toBe("true");
      expect(document.getElementById(`${refused.id}-error`)?.textContent).toBe(
        texts.Errors.required,
      );
      expect(refused.value).toBe("");
      expect(screen.getByRole("alert").textContent).toBe(
        `Please fix 1 field: ${label}.`,
      );
    },
  );
});

describe("F-08 AC-035 a published or retired version is read-only", () => {
  it("F-08 AC-035 a published version shows the note, its texts rendered, its tags and no save, discard or publish control", async () => {
    await renderInAdmin(openVersion("privacy", "v0.1"));
    screen.getByRole("heading", { level: 1, name: "Privacy policy v0.1" });
    expect(tags()).toEqual([texts.Policies.published, texts.Policies.reviewed]);
    expect(screen.getByRole("status").textContent).toBe(
      texts.Policies.readOnly,
    );
    screen.getByRole("heading", { level: 2, name: "English" });
    screen.getByRole("heading", { level: 2, name: "Spanish" });
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryAllByRole("button")).toEqual([]);
    const back = screen.getByRole("link", { name: "← Privacy policy" });
    expect(back.getAttribute("href")).toBe("/admin/content/policies/privacy");
  });

  it("F-08 AC-035 a retired version opens read-only as well", async () => {
    await privacyDraft();
    await repositories.policyVersions.publish(
      "privacy",
      "v0.2",
      "reviewed",
      "2026-12-07T18:00:00.000Z",
    );
    await renderInAdmin(openVersion("privacy", "v0.1"));
    expect(tags()).toEqual([texts.Policies.retired, texts.Policies.reviewed]);
    screen.getByText(texts.Policies.readOnly);
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryAllByRole("button")).toEqual([]);
  });

  it.each([
    ["privacy", "v9"],
    ["privacy", "draft"],
    ["unknown", "v0.1"],
  ])("F-08 AC-035 /admin/content/policies/%s/%s answers 404", async (id, v) => {
    await expect(openVersion(id, v)).rejects.toMatchObject({
      digest: "NEXT_HTTP_ERROR_FALLBACK;404",
    });
  });
});

describe("F-08 AC-050 leaving the draft editor", () => {
  it("F-08 AC-050 the Back link and the breadcrumb ask before leaving unsaved edits, not when clean", async () => {
    await privacyDraft();
    await renderInAdmin(openVersion("privacy", "v0.2"));
    const back = screen.getByRole("link", { name: "← Privacy policy" });
    fireEvent.click(back);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    fireEvent.change(field(texts.Policies.fields.title.en), {
      target: { value: "Changed" },
    });
    for (const link of [back, screen.getByRole("link", { name: "Policies" })]) {
      fireEvent.click(link);
      const dialog = screen.getByRole("alertdialog");
      expect(dialog.textContent).toContain(texts.Unsaved.title);
      fireEvent.click(
        within(dialog).getByRole("button", { name: texts.Unsaved.stay }),
      );
    }
    expect(field(texts.Policies.fields.title.en).value).toBe("Changed");
  });
});
