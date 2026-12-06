import type { Repositories } from "@wcs/server";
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
import PoliciesPage from "../app/admin/(frame)/content/policies/page";
import PolicyPage from "../app/admin/(frame)/content/policies/[policyId]/page";
import NewDraftPage, * as newDraftPage from "../app/admin/(frame)/content/policies/[policyId]/new/page";
import { policyUrl } from "../components/admin/content/new-draft-form";
import { UnsavedChangesProvider } from "../components/admin/form/unsaved-changes";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";
import { setLaunchContent } from "./content-helpers";

// The policies list, a policy's versions and the new draft form (F-08
// screens 13–15).

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
const push = vi.fn();
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push }),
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
  push.mockReset();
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

const params = (policyId: string) => ({
  params: Promise.resolve({ policyId }),
});

/** A draft v0.2 of the privacy policy, written on December 6. */
async function privacyDraft() {
  const published = await repositories.policyVersions.get("privacy", "v0.1");
  if (!published.ok || published.value === null) throw new Error("no seed");
  const { title, body } = published.value;
  const input = { policyId: "privacy", version: "v0.2", title, body } as const;
  await repositories.policyVersions.createDraft(
    { ...input, legalReview: "pending" },
    "2026-12-06T18:00:00.000Z",
  );
}

/** Each body row's cells, then the address its link opens. */
const rows = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => {
      const cells = [...row.children].map((cell) => cell.textContent);
      const link = row.querySelector("a")?.getAttribute("href");
      return [cells.join(" | "), link].filter(Boolean).join(" ");
    });

describe("F-08 AC-033 the policies and their versions", () => {
  it("F-08 AC-033 lists the eight policies with the published version, its legal review and the draft, each opening its versions", async () => {
    await privacyDraft();
    await renderInAdmin(PoliciesPage());
    screen.getByRole("heading", { level: 1, name: "Policies" });
    const policies = [
      ["booking", "Booking policies"],
      ["rules", "Session rules and safety"],
      ["liability", "Liability"],
      ["release", "Photo release"],
      ["gallery", "Gallery and download rules"],
      ["reviews", "Review policy"],
      ["terms", "Site terms"],
    ];
    expect(rows()).toEqual([
      ...policies.map(
        ([id, name]) =>
          `${name} | v0.1 | Under legal review | — /admin/content/policies/${id}`,
      ),
      "Privacy policy | v0.1 | Under legal review | v0.2 /admin/content/policies/privacy",
    ]);
  });

  it("F-08 AC-033 a policy's versions are listed newest first with status, legal review and dates, each opening its page; a draft offers no New draft and says why", async () => {
    await privacyDraft();
    await renderInAdmin(PolicyPage(params("privacy")));
    screen.getByRole("heading", { level: 1, name: "Privacy policy" });
    expect(rows()).toEqual([
      "v0.2 | Draft | Chosen at publish | — | Dec 6, 2026 /admin/content/policies/privacy/v0.2",
      "v0.1 | Published | Under legal review | Dec 1, 2026 | Dec 1, 2026 /admin/content/policies/privacy/v0.1",
    ]);
    expect(screen.getByRole("status").textContent).toBe(
      "This policy has a draft (v0.2). Publish or discard it to start another.",
    );
    expect(screen.queryByRole("link", { name: "New draft" })).toBeNull();
  });

  it("F-08 AC-033 a published draft lists its reviewed state and the retired version, and offers New draft again", async () => {
    await privacyDraft();
    const now = "2026-12-07T18:00:00.000Z";
    await repositories.policyVersions.publish(
      "privacy",
      "v0.2",
      "reviewed",
      now,
    );
    await renderInAdmin(PolicyPage(params("privacy")));
    expect(rows()).toEqual([
      "v0.2 | Published | Reviewed | Dec 7, 2026 | Dec 7, 2026 /admin/content/policies/privacy/v0.2",
      "v0.1 | Retired | Under legal review | Dec 1, 2026 | Dec 7, 2026 /admin/content/policies/privacy/v0.1",
    ]);
    const crumb = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(crumb.querySelector('[aria-current="page"]')?.tagName).toBe("SPAN");
    screen.getByRole("link", { name: "New draft" });
    cleanup();
    await renderInAdmin(PoliciesPage());
    expect(rows().at(-1)).toBe(
      "Privacy policy | v0.2 | Reviewed | — /admin/content/policies/privacy",
    );
  });

  it.each(["unknown", "Privacy", "pages"])(
    "F-08 AC-033 /admin/content/policies/%s answers 404, and so does its new draft",
    async (policyId) => {
      for (const page of [PolicyPage, NewDraftPage]) {
        await expect(page(params(policyId))).rejects.toMatchObject({
          digest: "NEXT_HTTP_ERROR_FALLBACK;404",
        });
      }
    },
  );
});

describe("F-08 AC-034 a new draft", () => {
  it("F-08 AC-034 a policy with no draft has no note and offers New draft", async () => {
    await renderInAdmin(PolicyPage(params("terms")));
    expect(screen.queryByRole("status")).toBeNull();
    const link = screen.getByRole("link", { name: "New draft" });
    expect(link.getAttribute("href")).toBe("/admin/content/policies/terms/new");
  });

  it("F-08 AC-034 suggests the next version and creates a draft copying the published texts in both languages", async () => {
    const published = await repositories.policyVersions.get("terms", "v0.1");
    if (!published.ok || published.value === null) throw new Error("no seed");
    fetchMock.mockResolvedValue(Response.json({}, { status: 201 }));
    await renderInAdmin(NewDraftPage(params("terms")));
    screen.getByRole("heading", { level: 1, name: "New draft of Site terms" });
    screen.getByText(
      "The draft starts as a copy of the published version v0.1, in English and Spanish.",
    );
    expect(newDraftPage.metadata.title).toBe(
      "New draft — Admin — Wild Canine Studios",
    );
    const version = screen.getByLabelText<HTMLInputElement>("Version");
    expect(version.value).toBe("v0.2");
    fireEvent.change(version, { target: { value: "v1" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Create draft" }));
    });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(policyUrl("terms"));
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({
      version: "v1",
      legalReview: "pending",
      title: published.value.title,
      body: published.value.body,
    });
    expect(push).toHaveBeenCalledWith("/admin/content/policies/terms");
  });
});

describe("F-08 AC-034 AC-038 a refused new draft", () => {
  it.each([
    [409, "version_not_greater", "Use a version greater than v0.1, like v0.2."],
    [400, "invalid_version", texts.Errors.invalid_version],
  ])(
    "F-08 AC-034 AC-038 a %s %s shows its message under the version, keeps the typed value and creates nothing",
    async (status, error, message) => {
      fetchMock.mockResolvedValue(
        Response.json({ error, path: ["version"] }, { status }),
      );
      await renderInAdmin(NewDraftPage(params("terms")));
      const version = screen.getByLabelText<HTMLInputElement>("Version");
      fireEvent.change(version, { target: { value: "v0.1" } });
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Create draft" }));
      });
      expect(version.getAttribute("aria-invalid")).toBe("true");
      expect(document.getElementById(`${version.id}-error`)?.textContent).toBe(
        message,
      );
      expect(version.value).toBe("v0.1");
      expect(push).not.toHaveBeenCalled();
    },
  );

  it.each([
    [409, "draft_exists"],
    [400, "unknown_field"],
  ] as const)(
    "F-08 AC-038 a refused %s %s shows its message from the admin message file",
    async (status, error) => {
      fetchMock.mockResolvedValue(Response.json({ error }, { status }));
      await renderInAdmin(NewDraftPage(params("terms")));
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Create draft" }));
      });
      expect(screen.getByRole("alert").textContent).toBe(texts.Errors[error]);
      expect(push).not.toHaveBeenCalled();
    },
  );
});
