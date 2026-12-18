import { cleanup, render, screen, within } from "@testing-library/react";
import { getServerSession } from "next-auth/next";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { adminSections, sectionMessageKey } from "../admin/sections";
import SectionPage, * as sectionPage from "../app/admin/(frame)/[section]/page";
import DashboardPage, * as dashboardPage from "../app/admin/(frame)/page";
import { dashboardShortcuts } from "../components/admin/dashboard/dashboard";
import { ADMIN_LOCALE, adminMessages, adminTranslator } from "../i18n/admin";
import { setLaunchContent } from "./content-helpers";

// The dashboard and the sections not built yet (F-08 screens 03, 04, 06).

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));

const texts = adminMessages.Admin;
const t = adminTranslator();
const unbuilt = adminSections.filter((section) => !section.built);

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
});

afterEach(async () => {
  cleanup();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  await setLaunchContent();
});

async function renderInAdmin(page: Promise<ReactNode>) {
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      {await page}
    </NextIntlClientProvider>,
  );
}

const openSection = (section: string) =>
  SectionPage({ params: Promise.resolve({ section }) });

const heading = (level: number, name: string) =>
  screen.getByRole("heading", { level, name });

describe("F-08 AC-023 the dashboard", () => {
  it("F-08 AC-023 greets the owner by the first name of the studio settings and is titled Dashboard", async () => {
    await renderInAdmin(DashboardPage());
    expect(heading(1, "Hello, Timofey")).toBeDefined();
    expect(screen.getByText(texts.Dashboard.intro)).toBeDefined();
    expect(dashboardPage.metadata.title).toBe(
      t("Metadata.title", { page: texts.Sections.dashboard }),
    );
  });

  it('F-08 AC-023 AC-019 shows the eight sections but the Dashboard in navigation order: name, description, "Not available yet" or "Open →"', async () => {
    await renderInAdmin(DashboardPage());
    const cards = within(screen.getByRole("list")).getAllByRole("link");
    expect(dashboardShortcuts).toEqual(adminSections.slice(1));
    expect(Object.keys(texts.Dashboard.descriptions)).toEqual(
      dashboardShortcuts.map((section) => section.id),
    );
    expect(cards).toHaveLength(8);
    dashboardShortcuts.forEach((section, index) => {
      const card = within(cards[index] ?? document.body);
      expect(cards[index]?.getAttribute("href")).toBe(section.path);
      const name = t(sectionMessageKey(section.id));
      expect(card.getByRole("heading", { level: 2, name })).toBeDefined();
      expect(
        card.getByText(texts.Dashboard.descriptions[section.id]),
      ).toBeDefined();
      const status = section.built
        ? texts.Dashboard.open
        : texts.Dashboard.notAvailable;
      expect(card.getByText(status)).toBeDefined();
    });
    expect(screen.getAllByText(texts.Dashboard.notAvailable)).toHaveLength(
      unbuilt.length,
    );
  });

  it.each([
    ["unavailable", { ok: false, error: { code: "unavailable" } }],
    ["invalid_document", { ok: false, error: { code: "invalid_document" } }],
    ["not_found", { ok: true, value: null }],
  ] as const)(
    'F-08 AC-024 a %s read of the studio settings greets with "Hello" alone, keeps the shortcuts and logs the type and code only',
    async (code, result) => {
      const repositories = await setLaunchContent();
      vi.spyOn(repositories.studioSettings, "get").mockResolvedValue(
        result.ok
          ? result
          : {
              ok: false,
              error: { ...result.error, documentType: "studioSettings" },
            },
      );
      const logged = vi.spyOn(console, "error").mockReturnValue();
      await renderInAdmin(DashboardPage());
      expect(heading(1, texts.Dashboard.greetingNoName)).toBeDefined();
      expect(screen.getAllByRole("link")).toHaveLength(8);
      expect(logged.mock.calls).toEqual([
        [`content read failed: studioSettings ${code}`],
      ]);
    },
  );
});

describe("F-08 AC-018 the sections not built yet", () => {
  it.each(unbuilt.map((section) => [section.id, section.path] as const))(
    "F-08 AC-018 /admin/%s shows the section's name, the notice and the way back to the dashboard",
    async (id, path) => {
      expect(path).toBe(`/admin/${id}`);
      await renderInAdmin(openSection(id));
      const name = t(sectionMessageKey(id));
      expect(heading(1, name)).toBeDefined();
      expect(heading(2, texts.NotAvailable.title)).toBeDefined();
      expect(screen.getByText(texts.NotAvailable.text)).toBeDefined();
      const back = screen.getByRole("link", { name: texts.NotAvailable.back });
      expect(back.getAttribute("href")).toBe("/admin");
      const params = Promise.resolve({ section: id });
      expect((await sectionPage.generateMetadata({ params })).title).toBe(
        t("Metadata.title", { page: name }),
      );
    },
  );

  it.each(["content", "services", "dashboard", "unknown", "Portfolio"])(
    "F-08 AC-018 /admin/%s is not a section page: it answers 404",
    async (id) => {
      await expect(openSection(id)).rejects.toMatchObject({
        digest: "NEXT_HTTP_ERROR_FALLBACK;404",
      });
    },
  );
});
