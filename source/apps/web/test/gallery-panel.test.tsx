import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { GalleryView as SessionGallery } from "../components/admin/photos/gallery-panel";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GalleryPanel } from "../components/admin/photos/gallery-panel";
import { PublishedResultProvider } from "../components/admin/photos/published-result";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";

// The published state of the Photos page (F-18 screens 04 to 07).

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const texts = adminMessages.Admin.Photos.gallery;
const published = {
  link: "https://studio.test/gallery/tok",
  password: "K7MQ-4RTX",
  closesAt: "2027-03-04T05:59:59.999Z",
  email: { state: "sent" },
};
const gallery = (over: Partial<SessionGallery> = {}): SessionGallery => ({
  state: "open",
  publishedAt: "2026-12-14T22:12:00.000Z",
  closesAt: "2027-03-04T05:59:59.999Z",
  email: { state: "sent", sentAt: "2026-12-14T22:12:00.000Z" },
  history: [{ kind: "published", by: "admin", at: "2026-12-14T22:12:00.000Z" }],
  link: "https://studio.test/gallery/tok",
  ...over,
});
const fetchMock = vi.fn();
const show = (g: SessionGallery, held = true) => (
  <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
    <PublishedResultProvider value={held ? published : undefined}>
      <GalleryPanel
        bookingId="b1"
        clientName="Sam Ortiz"
        gallery={g}
        photoCount={25}
      />
    </PublishedResultProvider>
  </NextIntlClientProvider>
);
const answer = (status: number, body: unknown) =>
  Promise.resolve({ ok: status < 300, json: () => Promise.resolve(body) });
const writeText = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  Object.assign(navigator, { clipboard: { writeText } });
  writeText.mockResolvedValue(undefined);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  refresh.mockReset();
  writeText.mockReset();
});

describe("GalleryPanel", () => {
  it("F-18 AC-007 AC-010 shows the link, the password once with Copy, the dates and the history", async () => {
    render(show(gallery()));
    expect(screen.getByText("Gallery open")).toBeTruthy();
    expect(
      screen.getByText(
        /Published Dec 14, 2026 · closes Mar 3, 2027 · 25 photos/,
      ),
    ).toBeTruthy();
    expect(screen.getByText("K7MQ-4RTX")).toBeTruthy();
    expect(screen.getByText(texts.passwordOnce)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: texts.copyPassword }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("K7MQ-4RTX"));
    fireEvent.click(screen.getByRole("button", { name: texts.copyLink }));
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith("https://studio.test/gallery/tok"),
    );
    expect(screen.getByText(/Gallery published, email sent/)).toBeTruthy();
  });

  it("F-18 AC-037 hides the password after a reload and says it is not recoverable", () => {
    render(show(gallery(), false));
    expect(screen.queryByText("K7MQ-4RTX")).toBeNull();
    expect(screen.getByText("••••••••")).toBeTruthy();
    expect(screen.getByText(texts.passwordHidden)).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: texts.copyPassword }),
    ).toBeNull();
  });

  it("F-18 AC-036 Send link again posts an empty body and says so", async () => {
    fetchMock.mockReturnValue(answer(200, { email: { state: "sent" } }));
    render(show(gallery()));
    fireEvent.click(screen.getByRole("button", { name: texts.sendLink }));
    await screen.findByText(texts.linkResent);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/admin/bookings/b1/gallery/resend");
    expect(init.body).toBeUndefined();
    expect(refresh).toHaveBeenCalled();
  });

  it("F-18 AC-009 AC-039 shows a failed email with its reason and Send again mails the held password", async () => {
    fetchMock.mockReturnValue(answer(200, { email: { state: "sent" } }));
    render(
      show(gallery({ email: { state: "failed", reason: "not_configured" } })),
    );
    expect(
      screen.getByText(/not sent \(reason: not_configured\)/),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: texts.sendAgain }));
    await screen.findByText(texts.resent);
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(JSON.parse(String(init.body))).toEqual({
      afterFailure: true,
      password: "K7MQ-4RTX",
    });
  });

  it("F-18 AC-039 tells the photographer to change the password when the page no longer holds it", async () => {
    fetchMock.mockReturnValue(answer(409, { error: "password_not_held" }));
    render(show(gallery({ email: { state: "failed", reason: "x" } }), false));
    fireEvent.click(screen.getByRole("button", { name: texts.sendAgain }));
    await screen.findByText(texts.error.password_not_held);
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(JSON.parse(String(init.body))).toEqual({ afterFailure: true });
  });

  it("F-18 AC-037 Change password asks first, then shows the new password once", async () => {
    fetchMock.mockReturnValue(
      answer(200, { email: { state: "sent" }, password: "NEW1-PASS" }),
    );
    render(show(gallery(), false));
    fireEvent.click(screen.getByRole("button", { name: texts.changePassword }));
    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByText(texts.changeDialog.text)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(
      within(dialog).getByRole("button", { name: texts.changeDialog.confirm }),
    );
    await screen.findByText("NEW1-PASS");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "/api/admin/bookings/b1/gallery/password",
    );
  });

  it("F-18 AC-037 Cancel leaves the password alone", () => {
    render(show(gallery()));
    fireEvent.click(screen.getByRole("button", { name: texts.changePassword }));
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: texts.changeDialog.cancel,
      }),
    );
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("F-18 AC-035 offers neither action for a closed gallery", () => {
    render(show(gallery({ state: "closed" }), false));
    expect(screen.getByText("Gallery closed")).toBeTruthy();
    expect(screen.queryByRole("button", { name: texts.sendLink })).toBeNull();
    expect(
      screen.queryByRole("button", { name: texts.changePassword }),
    ).toBeNull();
  });
});
