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
import EmailPage from "../app/admin/(frame)/content/emails/[key]/page";
import { UnsavedChangesProvider } from "../components/admin/form/unsaved-changes";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";
import { setLaunchContent } from "./content-helpers";

// Preview and test send in the email editor (F-09 screens 05, 06, 07, 09).

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));

const t = adminMessages.Admin.Emails.editor;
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

async function renderEditor(key: string) {
  const page: ReactNode = await EmailPage({ params: Promise.resolve({ key }) });
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      <UnsavedChangesProvider>{page}</UnsavedChangesProvider>
    </NextIntlClientProvider>,
  );
}

const answer = (body: unknown, status = 200) =>
  Promise.resolve(Response.json(body, { status }));
const click = (name: string) =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });

describe("F-09 AC-029 the preview", () => {
  it("F-09 AC-029 shows both emails with the sample note, in sandboxed frames, from the unsaved text", async () => {
    await renderEditor("booking-approved");
    fetchMock.mockImplementation(() =>
      answer({
        en: { subject: "Hi EN", html: "<p>English <b>mail</b></p>", text: "" },
        es: { subject: "Hola ES", html: "<p>Correo</p>", text: "" },
      }),
    );
    fireEvent.change(screen.getAllByLabelText("Subject")[0] as HTMLElement, {
      target: { value: "Typed {serviceName}" },
    });
    await click(t.preview);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("/api/admin/emails/booking-approved/preview");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body)).subject.en).toBe(
      "Typed {serviceName}",
    );
    const region = within(screen.getByRole("region", { name: t.previewTitle }));
    region.getByText(t.previewSample);
    region.getByText("Hi EN");
    region.getByText("Hola ES");
    const frames = region.getAllByTitle(/email as it will look/);
    expect(frames).toHaveLength(2);
    for (const frame of frames) {
      expect(frame.getAttribute("sandbox")).toBe("");
    }
    expect(frames[0]?.getAttribute("srcdoc")).toBe(
      "<p>English <b>mail</b></p>",
    );
    expect(screen.queryByText("mail")).toBeNull();
  });

  it("F-09 AC-029 a studio message previews English only", async () => {
    await renderEditor("new-booking-request");
    fetchMock.mockImplementation(() =>
      answer({ en: { subject: "S", html: "<p>x</p>", text: "" } }),
    );
    await click(t.preview);
    expect(screen.getAllByTitle(/email as it will look/)).toHaveLength(1);
  });

  it("F-09 AC-029 a placeholder error shows in words in place of the preview", async () => {
    await renderEditor("booking-approved");
    fetchMock.mockImplementation(() =>
      answer(
        {
          error: "invalid_input",
          errors: [
            { code: "unknown_placeholder", path: ["body", "en"], name: "nope" },
          ],
        },
        400,
      ),
    );
    await click(t.preview);
    expect(screen.queryByRole("region", { name: t.previewTitle })).toBeNull();
    const alert = screen.getByText(t.previewRefused).closest("div");
    expect(alert?.textContent).toContain("{nope} is not available");
  });

  it("F-09 AC-029 an unreachable preview says so", async () => {
    await renderEditor("booking-approved");
    fetchMock.mockImplementation(() => answer({ error: "unavailable" }, 503));
    await click(t.preview);
    screen.getByText(t.previewFailed);
  });
});

describe("F-09 AC-029 the test send", () => {
  it("F-09 AC-029 shows the hint and posts the test without a body", async () => {
    await renderEditor("booking-approved");
    screen.getByText(t.testHint);
    fetchMock.mockImplementation(() => answer({ ok: true }));
    await click(t.sendTest);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("/api/admin/emails/booking-approved/test");
    expect(init?.body).toBeUndefined();
  });

  it("F-09 AC-029 a client message says one in each language", async () => {
    await renderEditor("booking-approved");
    fetchMock.mockImplementation(() => answer({ ok: true }));
    await click(t.sendTest);
    screen.getByText(t.testSent);
    screen.getByText(t.testSentBoth);
  });

  it("F-09 AC-029 a studio message says only that the test was sent", async () => {
    expect(emailMessage("new-booking-request")?.recipient).toBe("studio");
    await renderEditor("new-booking-request");
    fetchMock.mockImplementation(() => answer({ ok: true }));
    await click(t.sendTest);
    screen.getByText(t.testSent);
    expect(screen.queryByText(t.testSentBoth)).toBeNull();
  });

  it.each([
    ["not_configured", "The email service is not set up."],
    ["unavailable", "The email service could not be reached. Try again."],
    ["rejected", "The test could not be sent. Try again."],
  ])("F-09 AC-029 a failed send (%s) says why", async (reason, words) => {
    await renderEditor("booking-approved");
    fetchMock.mockImplementation(() =>
      answer({ error: "send_failed", reason }, 502),
    );
    fireEvent.change(screen.getAllByLabelText("Subject")[0] as HTMLElement, {
      target: { value: "Kept {serviceName}" },
    });
    await click(t.sendTest);
    screen.getByText(t.testFailed);
    screen.getByText(words);
    expect(
      (screen.getAllByLabelText("Subject")[0] as HTMLInputElement).value,
    ).toBe("Kept {serviceName}");
  });

  it("F-09 AC-029 a network failure says the test could not be sent", async () => {
    await renderEditor("booking-approved");
    fetchMock.mockRejectedValue(new Error("offline"));
    await click(t.sendTest);
    screen.getByText(t.testReasons.other);
  });
});

describe("F-09 AC-031 the actions", () => {
  it("F-09 AC-031 Save, Preview and the test are buttons and Back is a link in the same footer", async () => {
    await renderEditor("booking-approved");
    for (const name of [t.sendTest, t.preview, adminMessages.Admin.Form.save]) {
      screen.getByRole("button", { name });
    }
    screen.getByRole("link", { name: t.back });
  });
});
