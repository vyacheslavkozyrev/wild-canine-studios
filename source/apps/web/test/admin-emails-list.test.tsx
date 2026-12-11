import { EMAIL_MESSAGES } from "@wcs/core";
import { cleanup, render, screen, within } from "@testing-library/react";
import { getServerSession } from "next-auth/next";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ContentPage from "../app/admin/(frame)/content/page";
import EmailsPage from "../app/admin/(frame)/content/emails/page";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";
import { setContentRepositories } from "../site/content";
import { setLaunchContent } from "./content-helpers";

// The Emails list and its row on Content (F-09 screens 01, 02 and 08).

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));

const texts = adminMessages.Admin;

beforeEach(async () => {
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
  await setLaunchContent();
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function renderInAdmin(page: Promise<ReactNode>) {
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      {await page}
    </NextIntlClientProvider>,
  );
}

describe("F-09 AC-026 the list of emails", () => {
  it("F-09 AC-026 Content has a fourth row, Emails, linking to the list", async () => {
    await renderInAdmin(ContentPage());
    const row = screen.getByRole("link", { name: /Emails/ });
    expect(row.getAttribute("href")).toBe("/admin/content/emails");
    expect(row.textContent).toContain("16 emails");
  });

  it("F-09 AC-026 lists the 16 messages in two groups, each name linking to its page, with when it is sent and its language tags", async () => {
    await renderInAdmin(EmailsPage());
    const clients = screen.getByRole("table", { name: texts.Emails.toClients });
    const studio = screen.getByRole("table", { name: texts.Emails.toStudio });
    const rows = (table: HTMLElement) =>
      within(table).getAllByRole("row").slice(1);
    expect(rows(clients)).toHaveLength(12);
    expect(rows(studio)).toHaveLength(4);
    const first = EMAIL_MESSAGES[0];
    if (first === undefined) throw new Error("catalog is empty");
    const [firstRow] = rows(clients);
    expect(
      within(firstRow as HTMLElement)
        .getByRole("link", { name: first.name })
        .getAttribute("href"),
    ).toBe(`/admin/content/emails/${first.key}`);
    expect(firstRow?.textContent).toContain(first.sentWhen);
    expect(firstRow?.textContent).toContain("EN");
    expect(firstRow?.textContent).toContain("ES");
    for (const row of rows(studio)) {
      expect(row.textContent).toContain("EN");
      expect(row.textContent).not.toContain("ES");
    }
  });
});

describe("F-09 AC-030 the emails cannot be read", () => {
  it("F-09 AC-030 shows the error in place of the list", async () => {
    const repositories = await setLaunchContent();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    setContentRepositories({
      ...repositories,
      emailTemplates: {
        ...repositories.emailTemplates,
        list: () =>
          Promise.resolve({
            ok: false as const,
            error: {
              code: "unavailable" as const,
              documentType: "emailTemplate" as const,
            },
          }),
      },
    });
    await renderInAdmin(EmailsPage());
    expect(screen.getByRole("alert").textContent).toBe(
      texts.Emails.unavailable,
    );
    expect(screen.queryByRole("table")).toBeNull();
  });
});
