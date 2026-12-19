import type { BookingDocument } from "@wcs/core";
import { createMemoryRepositories, type Repositories } from "@wcs/server";
import { cleanup, render, screen } from "@testing-library/react";
import { getServerSession } from "next-auth/next";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { adminSections, currentSection } from "../admin/sections";
import SessionsRoute, * as sessionsRoute from "../app/admin/(frame)/sessions/page";
import { dashboardShortcuts } from "../components/admin/dashboard/dashboard";
import { ADMIN_LOCALE, adminMessages, adminTranslator } from "../i18n/admin";
import * as content from "../site/content";

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));

// The Sessions page (F-34 screens 01 to 04).

const texts = adminMessages.Admin.Sessions;
let repositories: Repositories;

const booking = (
  id: string,
  agreedTime: string,
  status: BookingDocument["status"] = "confirmed",
): BookingDocument =>
  ({
    id,
    type: "booking",
    status,
    client: { name: `Client ${id}`, email: "s@example.com", phone: "1" },
    pets: [{ name: "Luna" }],
    preferredTimes: [],
    reschedules: [],
    agreedTime,
    terms: { name: { en: "Standard", es: "Estándar" } },
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  }) as unknown as BookingDocument;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-19T18:00:00.000Z"));
  vi.stubEnv("ADMIN_EMAIL", "owner@example.com");
  vi.stubEnv("AUTH_SECRET", "secret-value-for-tests-only-0123456789");
  vi.stubEnv("AUTH_GOOGLE_ID", "google-client-id-value");
  vi.stubEnv("AUTH_GOOGLE_SECRET", "google-client-secret-value");
  vi.stubEnv("AUTH_URL", "https://wildcaninestudios.com");
  vi.stubEnv("NEXTAUTH_URL", undefined);
  vi.mocked(getServerSession).mockResolvedValue({
    user: { email: "owner@example.com", name: "Google Name" },
    expires: "2027-01-01",
  });
  repositories = createMemoryRepositories();
  content.setContentRepositories(repositories);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function renderPage(month?: string) {
  const page = await SessionsRoute({
    searchParams: Promise.resolve(month === undefined ? {} : { month }),
  });
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      {page as ReactNode}
    </NextIntlClientProvider>,
  );
}

describe("F-34 the Sessions page", () => {
  it("F-34 AC-012 shows the days of the current month with their sessions, and is titled Sessions", async () => {
    await repositories.bookings.put(booking("a", "2026-12-20T16:00:00.000Z"));
    await repositories.bookings.put(booking("b", "2026-12-20T20:00:00.000Z"));
    await repositories.bookings.put(booking("c", "2027-01-05T16:00:00.000Z"));
    await renderPage();
    expect(
      screen.getByRole("heading", { level: 1, name: texts.title }),
    ).toBeDefined();
    expect(screen.getByText(texts.subtitle)).toBeDefined();
    expect(
      screen.getByRole("heading", { name: "Sunday, December 20" }),
    ).toBeDefined();
    expect(screen.getByText("Client a")).toBeDefined();
    expect(screen.getByText("Client b")).toBeDefined();
    expect(screen.queryByText("Client c")).toBeNull();
    expect(sessionsRoute.metadata.title).toBe(
      adminTranslator()("Metadata.title", { page: texts.title }),
    );
  });

  it("F-34 AC-013 opens the month of the query and falls back to the current month for an invalid one", async () => {
    await repositories.bookings.put(booking("c", "2027-01-05T16:00:00.000Z"));
    await renderPage("2027-01");
    expect(screen.getByRole("heading", { name: "January 2027" })).toBeDefined();
    expect(screen.getByText("Client c")).toBeDefined();
    cleanup();
    await renderPage("nonsense");
    expect(
      screen.getByRole("heading", { name: "December 2026" }),
    ).toBeDefined();
  });

  it("F-34 AC-017 reads with the clock of the page and never as a non-admin", async () => {
    vi.mocked(getServerSession).mockResolvedValue(null);
    const read = vi.spyOn(content, "storedSessions");
    await expect(renderPage()).rejects.toBeDefined();
    expect(read).not.toHaveBeenCalled();
    vi.mocked(getServerSession).mockResolvedValue({
      user: { email: "owner@example.com", name: "Google Name" },
      expires: "2027-01-01",
    });
    await renderPage("2027-02");
    expect(read).toHaveBeenCalledWith(
      true,
      "2027-02",
      new Date("2026-12-19T18:00:00.000Z"),
    );
  });

  it("F-34 AC-019 shows the empty notice for a month with no session", async () => {
    await renderPage("2027-03");
    expect(screen.getByText("No sessions in March 2027.")).toBeDefined();
  });

  it("F-34 AC-020 shows the error notice with a code and Try again to the page's own address", async () => {
    vi.spyOn(repositories.bookings, "list").mockResolvedValue({
      ok: false,
      error: { code: "unavailable", documentType: "booking" },
    });
    vi.spyOn(console, "error").mockReturnValue();
    await renderPage("2027-03");
    expect(screen.getByRole("alert").textContent).toContain("unavailable");
    expect(
      screen.getByRole("link", { name: texts.retry }).getAttribute("href"),
    ).toBe("/admin/sessions?month=2027-03");
    expect(screen.queryByText("No sessions in March 2027.")).toBeNull();
  });

  it("F-34 AC-021 the section is built: no not-available page, the Photos page keeps Sessions highlighted and the dashboard links open it", () => {
    const section = adminSections.find(({ id }) => id === "sessions");
    expect(section).toMatchObject({ path: "/admin/sessions", built: true });
    expect(currentSection("/admin/sessions")).toBe("sessions");
    expect(currentSection("/admin/bookings/b1/photos")).toBe("sessions");
    expect(dashboardShortcuts.map(({ path }) => path)).toContain(
      "/admin/sessions",
    );
  });

  it("F-34 AC-022 shows a session of a deposit-not-paid booking with its state as text", async () => {
    await repositories.bookings.put(
      booking("d", "2026-12-22T16:00:00.000Z", "awaiting_deposit"),
    );
    await renderPage();
    expect(screen.getByText(texts.states.awaiting_deposit)).toBeDefined();
  });
});
