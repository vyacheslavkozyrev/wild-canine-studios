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
import { PublishDialog } from "../components/admin/content/publish-dialog";
import { UnsavedChangesProvider } from "../components/admin/form/unsaved-changes";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";
import { setLaunchContent } from "./content-helpers";

// Discarding and publishing a policy draft (F-08 screens 17, 18).

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
const push = vi.fn();
const refresh = vi.fn();
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push, refresh }),
}));

const texts = adminMessages.Admin;
const policies = texts.Policies;
const fetchMock = vi.fn<typeof fetch>();
const draftUrl = "/api/admin/content/policies/privacy/v0.2";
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
  push.mockReset();
  refresh.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  repositories = await setLaunchContent();
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

/** The editor of a draft v0.2 of the privacy policy (v0.1 published). */
async function openDraft() {
  const published = await repositories.policyVersions.get("privacy", "v0.1");
  if (!published.ok || published.value === null) throw new Error("no seed");
  const { title, body } = published.value;
  const draft = await repositories.policyVersions.createDraft(
    {
      policyId: "privacy",
      version: "v0.2",
      title,
      body,
      legalReview: "pending",
    },
    "2026-12-06T18:00:00.000Z",
  );
  if (!draft.ok) throw new Error("no draft");
  const page: ReactNode = await PolicyVersionPage({
    params: Promise.resolve({ policyId: "privacy", version: "v0.2" }),
  });
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      <UnsavedChangesProvider>{page}</UnsavedChangesProvider>
    </NextIntlClientProvider>,
  );
  return draft.value;
}

const button = (name: string, within_: HTMLElement = document.body) =>
  within(within_).getByRole("button", { name });
const click = (target: HTMLElement) =>
  act(async () => {
    fireEvent.click(target);
  });
const dialog = () => screen.getByRole("alertdialog");
const radio = (name: string) =>
  within(dialog()).getByRole<HTMLInputElement>("radio", { name });
const titleEn = () =>
  screen.getByLabelText<HTMLInputElement>(policies.fields.title.en, {
    selector: "input",
  });
const answer = (body: unknown, status = 200) =>
  fetchMock.mockResolvedValueOnce(Response.json(body, { status }));

describe("F-08 AC-036 discarding a draft", () => {
  it("F-08 AC-036 Discard draft asks with Discard and Keep editing, focus on Keep editing; Keep editing changes nothing and returns focus", async () => {
    await openDraft();
    const opener = button(policies.discard);
    opener.focus();
    await click(opener);
    expect(dialog().getAttribute("aria-modal")).toBe("true");
    // Outside the editor's form: Enter in the dialog never saves the draft.
    expect(dialog().closest("form")).toBeNull();
    within(dialog()).getByRole("heading", { name: "Discard draft v0.2?" });
    expect(dialog().textContent).toContain("This can't be undone.");
    const keep = button(policies.keepEditing, dialog());
    button(policies.discardConfirm, dialog());
    expect(document.activeElement).toBe(keep);
    await click(keep);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it("F-08 AC-036 Discard deletes the draft through discardPolicyDraft's route and returns to the version list", async () => {
    const draft = await openDraft();
    answer(draft);
    await click(button(policies.discard));
    await click(button(policies.discardConfirm, dialog()));
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(draftUrl);
    expect(init?.method).toBe("DELETE");
    expect(push).toHaveBeenCalledWith("/admin/content/policies/privacy");
  });

  it("F-08 AC-036 Escape and a tap on the dimmed page close the dialog without discarding", async () => {
    await openDraft();
    await click(button(policies.discard));
    fireEvent.keyDown(dialog(), { key: "Escape" });
    expect(screen.queryByRole("alertdialog")).toBeNull();
    await click(button(policies.discard));
    const scrim = dialog().previousElementSibling;
    if (!(scrim instanceof HTMLElement)) throw new Error("no scrim");
    await click(scrim);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("F-08 AC-038 refusals in the dialogs", () => {
  it.each([
    ["not_a_draft", 409, texts.Errors.not_a_draft],
    ["not_found", 404, texts.Errors.not_found],
    ["unavailable", 503, texts.Form.failed],
  ])(
    "F-08 AC-038 a discard answered %s shows its message in the dialog and stays",
    async (error, status, message) => {
      await openDraft();
      answer({ error }, status);
      await click(button(policies.discard));
      await click(button(policies.discardConfirm, dialog()));
      expect(within(dialog()).getByRole("alert").textContent).toBe(message);
      expect(push).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["not_a_draft", 409, texts.Errors.not_a_draft],
    ["not_found", 404, texts.Errors.not_found],
    ["invalid_legal_review", 400, texts.Errors.invalid_legal_review],
    ["unavailable", 503, texts.Form.failed],
  ])(
    "F-08 AC-038 a publish answered %s shows its message in the dialog and stays",
    async (error, status, message) => {
      await openDraft();
      answer({ error, path: ["legalReview"] }, status);
      await click(button(policies.publish));
      await click(button(policies.publishConfirm, dialog()));
      expect(within(dialog()).getByRole("alert").textContent).toBe(message);
      expect(refresh).not.toHaveBeenCalled();
    },
  );
});

describe("F-08 AC-037 publishing a draft", () => {
  it("F-08 AC-037 Publish… on a saved draft asks at once, with Still under legal review selected and focused", async () => {
    await openDraft();
    await click(button(policies.publish));
    expect(fetchMock).not.toHaveBeenCalled();
    within(dialog()).getByRole("heading", {
      name: "Publish v0.2 of Privacy policy?",
    });
    expect(dialog().textContent).toContain(
      "The site will show it now, and v0.1 will be retired.",
    );
    within(dialog()).getByRole("group", { name: policies.legalReview });
    expect(radio(policies.choice.pending).checked).toBe(true);
    expect(radio(policies.choice.reviewed).checked).toBe(false);
    expect(document.activeElement).toBe(radio(policies.choice.pending));
    button(policies.cancel, dialog());
  });

  it.each([
    ["pending", policies.choice.pending],
    ["reviewed", policies.choice.reviewed],
  ])(
    "F-08 AC-037 Publish sends the chosen legal review (%s) to publishPolicy's route and shows the published version",
    async (legalReview, choice) => {
      const draft = await openDraft();
      answer({ ...draft, status: "published", legalReview });
      await click(button(policies.publish));
      fireEvent.click(radio(choice));
      await click(button(policies.publishConfirm, dialog()));
      const [url, init] = fetchMock.mock.calls[0] ?? [];
      expect(url).toBe(`${draftUrl}/publish`);
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual({ legalReview });
      expect(screen.queryByRole("alertdialog")).toBeNull();
      expect(refresh).toHaveBeenCalledTimes(1);
    },
  );

  it("F-08 AC-037 the first publish of a policy names no version to retire", () => {
    render(
      <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
        <PublishDialog
          url={draftUrl}
          version="v0.1"
          policyName="Privacy policy"
          published={null}
          onCancel={() => undefined}
          onPublished={() => undefined}
        />
      </NextIntlClientProvider>,
    );
    expect(dialog().textContent).toContain(policies.publishTextFirst);
    expect(dialog().textContent).not.toContain("will be retired");
  });

  it("F-08 AC-037 Cancel and Escape change nothing and return focus to Publish…", async () => {
    await openDraft();
    const opener = button(policies.publish);
    opener.focus();
    await click(opener);
    await click(button(policies.cancel, dialog()));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
    await click(opener);
    fireEvent.keyDown(dialog(), { key: "Escape" });
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("F-08 AC-037 Tab stays inside the dialog", async () => {
    await openDraft();
    await click(button(policies.publish));
    const first = radio(policies.choice.pending);
    const last = button(policies.publishConfirm, dialog());
    last.focus();
    fireEvent.keyDown(last, { key: "Tab" });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(first, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);
  });

  it("F-08 AC-037 Publish… saves unsaved edits first, then asks", async () => {
    const draft = await openDraft();
    answer({ ...draft, title: { ...draft.title, en: "Changed" } });
    fireEvent.change(titleEn(), { target: { value: "Changed" } });
    await click(button(policies.publish));
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(draftUrl);
    expect(init?.method).toBe("PUT");
    expect(JSON.parse(String(init?.body))).toMatchObject({
      legalReview: "pending",
      title: { en: "Changed" },
    });
    within(dialog()).getByRole("heading", {
      name: "Publish v0.2 of Privacy policy?",
    });
  });

  it.each([
    ["refused", { error: "required", path: ["title", "en"] }, 400],
    ["failed", { error: "unavailable" }, 503],
  ])(
    "F-08 AC-037 a %s save of unsaved edits shows its message and opens no confirmation",
    async (_case, body, status) => {
      await openDraft();
      answer(body, status);
      fireEvent.change(titleEn(), { target: { value: "" } });
      await click(button(policies.publish));
      expect(screen.queryByRole("alertdialog")).toBeNull();
      const message =
        status === 400 ? texts.Errors.required : texts.Form.failed;
      expect(document.body.textContent).toContain(message);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    },
  );
});
