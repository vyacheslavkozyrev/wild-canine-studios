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
import * as content from "../site/content";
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

  it("F-23 AC-036 keeps the eight section links in a Go to row below the panels, each to the same address as before", async () => {
    await renderInAdmin(DashboardPage());
    const nav = screen.getByRole("navigation", { name: texts.Dashboard.goTo });
    const links = within(nav).getAllByRole("link");
    expect(dashboardShortcuts).toEqual(adminSections.slice(1));
    expect(links).toHaveLength(8);
    dashboardShortcuts.forEach((section, index) => {
      expect(links[index]?.getAttribute("href")).toBe(section.path);
      expect(links[index]?.textContent).toBe(t(sectionMessageKey(section.id)));
    });
  });

  it("F-23 AC-037 shows every panel under a heading, from the admin texts, with the greeting kept", async () => {
    await renderInAdmin(DashboardPage());
    expect(heading(1, "Hello, Timofey")).toBeDefined();
    const panels = texts.Dashboard.panels;
    for (const title of [
      panels.states.title,
      panels.requests.title,
      panels.upcoming.title,
      panels.missingSignatures.title,
      panels.toDeliver.title,
      panels.waiting.title,
      panels.payments.title,
      panels.referrals.title,
      panels.reviews.title,
      panels.closing.title,
      panels.deleting.title,
    ]) {
      expect(heading(2, title)).toBeDefined();
    }
  });

  it("F-23 AC-031 reads the panels with the clock of the page and never as a non-admin", async () => {
    vi.mocked(getServerSession).mockResolvedValue(null);
    const read = vi.spyOn(content, "storedDashboard");
    await expect(DashboardPage()).rejects.toBeDefined();
    expect(read).not.toHaveBeenCalled();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-18T15:00:00Z"));
    vi.mocked(getServerSession).mockResolvedValue({
      user: { email: "owner@example.com", name: "Google Name" },
      expires: "2027-01-01",
    });
    await DashboardPage();
    expect(read).toHaveBeenCalledWith(true, new Date("2026-12-18T15:00:00Z"));
    vi.useRealTimers();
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
      expect(
        within(
          screen.getByRole("navigation", { name: texts.Dashboard.goTo }),
        ).getAllByRole("link"),
      ).toHaveLength(8);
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
