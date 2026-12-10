import { emailMessage } from "@wcs/core";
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
import EmailPage, * as emailPage from "../app/admin/(frame)/content/emails/[key]/page";
import { emailUrl } from "../components/admin/emails/email-editor";
import { UnsavedChangesProvider } from "../components/admin/form/unsaved-changes";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";
import { setContentRepositories } from "../site/content";
import { setLaunchContent } from "./content-helpers";

// The email editor (F-09 screens 03, 04, 07 and 09).

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));

const texts = adminMessages.Admin;
const fetchMock = vi.fn<typeof fetch>();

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
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  await setLaunchContent();
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function renderInAdmin(page: Promise<ReactNode>) {
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      <UnsavedChangesProvider>{await page}</UnsavedChangesProvider>
    </NextIntlClientProvider>,
  );
}

const open = (key: string) => EmailPage({ params: Promise.resolve({ key }) });
const answer = (body: unknown, status = 200) =>
  Promise.resolve(Response.json(body, { status }));
const section = (name: string) => screen.getByRole("region", { name });
const subject = (name: string) =>
  within(section(name)).getByLabelText<HTMLInputElement>("Subject");
const text = (name: string) =>
  within(section(name)).getByLabelText<HTMLTextAreaElement>("Text");
const save = () =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name: texts.Form.save }));
  });

describe("F-09 AC-027 the editor of a message", () => {
  it("F-09 AC-027 shows the name, when it is sent, the placeholders with the required ones marked, and both languages", async () => {
    await renderInAdmin(open("booking-approved"));
    const message = emailMessage("booking-approved");
    screen.getByRole("heading", { level: 1, name: message?.name });
    screen.getByText(message?.sentWhen ?? "");
    const card = within(
      screen.getByRole("region", {
        name: texts.Emails.editor.placeholdersTitle,
      }),
    );
    for (const { name, required } of message?.placeholders ?? []) {
      const item = card.getByText(`{${name}}`).closest("li");
      expect(item?.textContent?.includes(texts.Emails.editor.required)).toBe(
        required,
      );
    }
    expect(subject("English").value).not.toBe("");
    expect(text("English").value).toContain("{paymentLink}");
    expect(text("Spanish").value).toContain("{paymentLink}");
    expect(
      screen
        .getByRole("link", { name: texts.Emails.editor.back })
        .getAttribute("href"),
    ).toBe("/admin/content/emails");
    const metadata = await emailPage.generateMetadata({
      params: Promise.resolve({ key: "booking-approved" }),
    });
    expect(metadata.title).toContain(message?.name);
  });

  it("F-09 AC-027 a studio message has English only, with its note", async () => {
    await renderInAdmin(open("new-booking-request"));
    expect(screen.queryByRole("region", { name: "Spanish" })).toBeNull();
    screen.getByText(texts.Emails.editor.studioOnly);
    expect(text("English").value).toContain("{adminLink}");
  });

  it("F-09 AC-027 an unknown key answers 404", async () => {
    await expect(open("nope")).rejects.toMatchObject({
      digest: "NEXT_HTTP_ERROR_FALLBACK;404",
    });
  });

  it("F-09 AC-030 unreadable templates show the error and no fields", async () => {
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
    await renderInAdmin(open("booking-approved"));
    expect(screen.getByRole("alert").textContent).toBe(
      texts.Emails.unavailable,
    );
    expect(screen.queryByLabelText("Subject")).toBeNull();
  });
});

describe("F-09 AC-028 saving a message", () => {
  it("F-09 AC-028 sends the texts to the message's route and shows the saved message", async () => {
    await renderInAdmin(open("booking-approved"));
    fireEvent.change(subject("English"), { target: { value: "Approved!" } });
    fetchMock.mockImplementation(() =>
      answer({
        key: "booking-approved",
        subject: { en: "Approved!" },
        body: {},
      }),
    );
    let resolve: (value: Response) => void = () => undefined;
    fetchMock.mockReturnValueOnce(
      new Promise<Response>((r) => {
        resolve = r;
      }),
    );
    await save();
    expect(
      screen.getByRole("button", { name: texts.Form.saving }),
    ).toHaveProperty("disabled", true);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(emailUrl("booking-approved"));
    expect(init?.method).toBe("PUT");
    const sent = JSON.parse(String(init?.body));
    expect(sent.key).toBe("booking-approved");
    expect(sent.subject.en).toBe("Approved!");
    expect(typeof sent.subject.es).toBe("string");
    await act(async () => {
      resolve(
        Response.json({
          key: "booking-approved",
          subject: sent.subject,
          body: sent.body,
        }),
      );
    });
    expect(screen.getByRole("status").textContent).toBe(
      texts.Emails.editor.saved,
    );
    expect(subject("English").value).toBe("Approved!");
  });

  it("F-09 AC-028 a studio message sends English only", async () => {
    await renderInAdmin(open("new-booking-request"));
    fetchMock.mockReturnValue(
      answer({
        key: "new-booking-request",
        subject: { en: "x" },
        body: { en: "y" },
      }),
    );
    await save();
    const sent = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(Object.keys(sent.subject)).toEqual(["en"]);
    expect(Object.keys(sent.body)).toEqual(["en"]);
  });

  it("F-09 AC-028 a refused save shows each error in words beside its field and in a summary, keeps the typed text and focuses the first wrong field", async () => {
    await renderInAdmin(open("booking-approved"));
    const typed = "Pay here: {paymentUrl}";
    fireEvent.change(text("English"), { target: { value: typed } });
    fireEvent.change(text("Spanish"), { target: { value: "Sin enlace" } });
    fetchMock.mockReturnValue(
      answer(
        {
          error: "invalid_input",
          errors: [
            {
              code: "unknown_placeholder",
              path: ["body", "en"],
              name: "paymentUrl",
            },
            {
              code: "missing_placeholder",
              path: ["body", "es"],
              name: "paymentLink",
            },
          ],
        },
        400,
      ),
    );
    await save();
    const message = (field: HTMLElement) =>
      document.getElementById(
        `${field
          .getAttribute("aria-describedby")
          ?.split(" ")
          .find((id) => id.endsWith("-error"))}`,
      )?.textContent;
    expect(message(text("English"))).toBe(
      "{paymentUrl} is not available in this message.",
    );
    expect(message(text("Spanish"))).toBe(
      "{paymentLink} is required in the Spanish text.",
    );
    const summary = screen.getAllByRole("alert")[0];
    expect(summary?.textContent).toContain(
      "2 things to fix. Nothing was saved.",
    );
    expect(summary?.textContent).toContain(
      "English text: {paymentUrl} is not available in this message.",
    );
    expect(summary?.textContent).toContain(
      "Spanish text: {paymentLink} is required.",
    );
    expect(document.activeElement).toBe(text("English"));
    expect(text("English").value).toBe(typed);
    expect(text("Spanish").value).toBe("Sin enlace");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("F-09 AC-028 a failed save shows Couldn't save and keeps the text", async () => {
    await renderInAdmin(open("booking-approved"));
    fireEvent.change(subject("English"), { target: { value: "Kept" } });
    fetchMock.mockReturnValue(answer({ error: "unavailable" }, 503));
    await save();
    expect(screen.getByRole("alert").textContent).toBe(texts.Form.failed);
    expect(subject("English").value).toBe("Kept");
  });

  it("F-09 AC-028 asks before the Back link leaves unsaved edits, not when clean", async () => {
    await renderInAdmin(open("booking-approved"));
    const back = screen.getByRole("link", { name: texts.Emails.editor.back });
    fireEvent.click(back);
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.change(subject("English"), { target: { value: "Changed" } });
    fireEvent.click(back);
    screen.getByText(texts.Unsaved.title);
  });
});
