import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { getServerSession } from "next-auth/next";
import { POLICY_IDS } from "@wcs/core";
import type { Repositories } from "@wcs/server";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ContentPage from "../app/admin/(frame)/content/page";
import StudioSettingsPage from "../app/admin/(frame)/content/studio/page";
import { STUDIO_URL } from "../components/admin/content/studio-form";
import { ErrorSummary } from "../components/admin/form/error-summary";
import { UnsavedChangesProvider } from "../components/admin/form/unsaved-changes";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";
import { launchStudio, setLaunchContent } from "./content-helpers";

// The Content section and the studio settings form (F-08 screens 07–10).

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));

const texts = adminMessages.Admin;
const studio = texts.Studio;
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

const field = (label: string) =>
  screen.getByLabelText(
    new RegExp(`^${label}( \\(optional\\))?$`),
  ) as HTMLInputElement;

function type(label: string, value: string) {
  fireEvent.change(field(label), { target: { value } });
}

async function submit() {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: texts.Form.save }));
  });
}

const answer = (body: unknown, status = 200) =>
  Promise.resolve(Response.json(body, { status }));

describe("F-08 AC-025 the Content section", () => {
  it("F-08 AC-025 lists its four parts, each a whole-row link", async () => {
    await renderInAdmin(ContentPage());
    screen.getByRole("heading", { level: 1, name: texts.Sections.content });
    const parts = [...screen.getByRole("list").querySelectorAll("a")];
    expect(
      parts.map(
        (a) =>
          `${a.querySelector("h2")?.textContent} ${a.getAttribute("href")}`,
      ),
    ).toEqual([
      "Studio settings /admin/content/studio",
      "Page texts /admin/content/pages",
      "Policies /admin/content/policies",
      "Emails /admin/content/emails",
    ]);
  });

  /** Each part's title, then its right-hand note. */
  const notes = () =>
    [...screen.getByRole("list").querySelectorAll("a")].map(
      (a) =>
        `${a.querySelector("h2")?.textContent}: ${a.lastElementChild?.textContent}`,
    );

  it("F-08 AC-025 notes the settings' last change, the number of page texts and the policies under legal review", async () => {
    await renderInAdmin(ContentPage());
    expect(notes()).toEqual([
      "Studio settings: Changed Dec 5, 2026",
      "Page texts: 7 texts",
      "Policies: None under legal review",
      "Emails: 18 emails",
    ]);
  });

  it("F-08 AC-025 dates the change in the studio's time zone and counts only published versions under legal review", async () => {
    // 03:00 UTC on December 7 is still December 6 in Buffalo Grove.
    const now = "2026-12-07T03:00:00.000Z";
    await repositories.studioSettings.put({ ...launchStudio, updatedAt: now });
    const published = await repositories.policyVersions.get("privacy", "v0.1");
    if (!published.ok || published.value === null) throw new Error("no seed");
    const { title, body } = published.value;
    const draft = {
      policyId: "privacy",
      version: "v0.2",
      title,
      body,
    } as const;
    await repositories.policyVersions.createDraft(
      { ...draft, legalReview: "pending" },
      now,
    );
    await repositories.policyVersions.publish(
      "privacy",
      "v0.2",
      "pending",
      now,
    );
    // A draft under legal review is not counted, only published versions.
    const next = await repositories.policyVersions.createDraft(
      { ...draft, version: "v0.3", legalReview: "pending" },
      now,
    );
    expect(next.ok).toBe(true);
    await renderInAdmin(ContentPage());
    expect(notes()).toEqual([
      "Studio settings: Changed Dec 6, 2026",
      "Page texts: 7 texts",
      "Policies: 1 under legal review",
      "Emails: 18 emails",
    ]);
  });

  it("F-08 AC-025 says none is under legal review once every published version is reviewed", async () => {
    const now = "2026-12-07T03:00:00.000Z";
    for (const policyId of POLICY_IDS) {
      const seeded = await repositories.policyVersions.get(policyId, "v0.1");
      if (!seeded.ok || seeded.value === null) throw new Error("no seed");
      const { title, body } = seeded.value;
      const draft = await repositories.policyVersions.createDraft(
        { policyId, version: "v0.2", title, body, legalReview: "pending" },
        now,
      );
      const published = await repositories.policyVersions.publish(
        policyId,
        "v0.2",
        "reviewed",
        now,
      );
      expect([draft.ok, published.ok]).toEqual([true, true]);
    }
    await renderInAdmin(ContentPage());
    expect(notes()[2]).toBe("Policies: None under legal review");
  });
});

describe("F-08 AC-026 the studio settings form", () => {
  it("F-08 AC-026 is filled with the stored settings, each field labelled, the statements by language", async () => {
    await renderInAdmin(StudioSettingsPage());
    const area = launchStudio.serviceArea;
    const shown: [string, string][] = [
      [studio.name, launchStudio.name],
      [studio.ownerFirstName, launchStudio.ownerFirstName],
      [studio.email, launchStudio.email],
      [studio.phone, launchStudio.phone],
      [studio.siteUrl, launchStudio.siteUrl],
      [studio.instagramHandle, launchStudio.instagramHandle],
      [studio.baseCity, area.baseCity],
      [studio.baseState, area.baseState],
      [studio.radiusMiles, String(area.radiusMiles)],
      ["Statement — English", area.statement.en],
      ["Statement — Spanish", area.statement.es],
    ];
    for (const [label, value] of shown) expect(field(label).value).toBe(value);
    expect(screen.getAllByText(texts.Form.optional)).toHaveLength(2);
    expect(screen.getByText(studio.siteUrlHint)).toBeDefined();
  });
});

describe("F-08 AC-027 saving the studio settings", () => {
  it("F-08 AC-027 sends the form to the admin route and shows the saved values", async () => {
    await renderInAdmin(StudioSettingsPage());
    type(studio.name, "New Name");
    const saved = { ...launchStudio, name: "New Name Saved" };
    fetchMock.mockReturnValue(answer(saved));
    await submit();
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(STUDIO_URL);
    expect(init?.method).toBe("PUT");
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    expect(body).toMatchObject({
      name: "New Name",
      serviceArea: { radiusMiles: launchStudio.serviceArea.radiusMiles },
    });
    expect(screen.getByRole("status").textContent).toBe(texts.Form.saved);
    expect(field(studio.name).value).toBe("New Name Saved");
  });
});

describe("F-08 AC-028 a value core refuses", () => {
  it("F-08 AC-028 is shown by its field, named in the summary, and gets focus; the typed values stay", async () => {
    await renderInAdmin(StudioSettingsPage());
    type(studio.email, "info@wildcaninestudios");
    type(studio.radiusMiles, "ten");
    fetchMock.mockReturnValue(
      answer({ error: "invalid_email", path: ["email"] }, 400),
    );
    await submit();
    const email = field(studio.email);
    expect(email.getAttribute("aria-invalid")).toBe("true");
    const message = document.getElementById(
      email.getAttribute("aria-describedby") ?? "",
    );
    expect(message?.textContent).toBe(texts.Errors.invalid_email);
    expect(document.activeElement).toBe(email);
    expect(screen.getByRole("alert").textContent).toBe(
      "Please fix 1 field: Email.",
    );
    expect(email.value).toBe("info@wildcaninestudios");
    expect(field(studio.radiusMiles).value).toBe("ten");
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(body.serviceArea.radiusMiles).toBe("ten");
  });

  it.each([
    [[], undefined],
    [["Email"], "Please fix 1 field: Email."],
    [
      ["Email", "Instagram handle"],
      "Please fix 2 fields: Email, Instagram handle.",
    ],
  ])("F-08 AC-028 the summary of %j reads %s", async (labels, expected) => {
    await renderInAdmin(<ErrorSummary labels={labels} />);
    expect(screen.queryByRole("alert")?.textContent).toBe(expected);
  });
});

describe("F-08 AC-029 a save that fails", () => {
  it('F-08 AC-029 shows "Saving…" disabled, then "Couldn\'t save" with the typed values kept', async () => {
    await renderInAdmin(StudioSettingsPage());
    type(studio.phone, "(847) 555-0199");
    let finish: (response: Response) => void = () => undefined;
    fetchMock.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    fireEvent.click(screen.getByRole("button", { name: texts.Form.save }));
    const button = screen.getByRole("button", { name: texts.Form.saving });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    await act(async () => {
      finish(Response.json({ error: "unavailable" }, { status: 503 }));
    });
    expect(screen.getByRole("alert").textContent).toBe(texts.Form.failed);
    expect(field(studio.phone).value).toBe("(847) 555-0199");
    expect(screen.queryByText(texts.Form.saved)).toBeNull();
  });
});

describe("F-08 AC-050 leaving the studio settings", () => {
  it("F-08 AC-050 asks before the Back link leaves unsaved edits, not when clean", async () => {
    await renderInAdmin(StudioSettingsPage());
    const back = screen.getByRole("link", { name: studio.back });
    fireEvent.click(back);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    type(studio.baseCity, "Wheeling");
    fireEvent.click(back);
    expect(screen.getByRole("alertdialog").textContent).toContain(
      texts.Unsaved.title,
    );
  });
});
