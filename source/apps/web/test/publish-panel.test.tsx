import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
  waitFor,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PublishPanel } from "../components/admin/photos/publish-panel";
import type { PhotoListData } from "../components/admin/photos/use-photo-refresh";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";

// The Publish the gallery panel and its confirmation (F-18 screens 01 to 03).

const texts = adminMessages.Admin.Photos.publish;
const facts = {
  clientEmail: "sam@example.com",
  language: "en" as const,
  closesAt: "2027-03-04T05:59:59.999Z",
  windowDays: 60,
};
const counts = (
  over: Partial<PhotoListData["counts"]>,
): PhotoListData["counts"] => ({
  total: 25,
  ready: 25,
  processing: 0,
  uploading: 0,
  failed: 0,
  ...over,
});
const fetchMock = vi.fn();
const onPublished = vi.fn();
const show = (c: PhotoListData["counts"], f: typeof facts | null = facts) => (
  <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
    <PublishPanel
      bookingId="b1"
      clientName="Sam Ortiz"
      counts={c}
      facts={f ?? undefined}
      onPublished={onPublished}
    />
  </NextIntlClientProvider>
);
const confirmButton = () =>
  within(screen.getByRole("alertdialog")).getByRole("button", {
    name: texts.dialog.confirm,
  });
const button = () =>
  screen.getByRole<HTMLButtonElement>("button", { name: texts.button });

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  onPublished.mockReset();
});

describe("PublishPanel", () => {
  it("F-18 AC-001 AC-010 offers Publish gallery when every photo is ready, with the close date", () => {
    render(show(counts({})));
    expect(button().disabled).toBe(false);
    expect(screen.getByText(/All 25 photos are ready\./)).toBeTruthy();
    expect(
      screen.getByText(/stays open for 60 days \(closes Mar 3, 2027\)/),
    ).toBeTruthy();
  });

  it.each([
    [
      { total: 25, ready: 22, processing: 2, failed: 1 },
      "Not yet: 2 photos are still processing and 1 has failed.",
      "Wait for the processing ones, then remove the failed photo and upload it again.",
    ],
    [
      { total: 3, ready: 1, uploading: 1, processing: 1 },
      "Not yet: 2 photos are still processing.",
      "Wait until they are ready.",
    ],
    [
      { total: 3, ready: 2, failed: 1 },
      "Not yet: 1 photo has failed.",
      "Remove the failed photo and upload it again.",
    ],
    [{ total: 0, ready: 0 }, "Not yet: no photos have been uploaded.", null],
  ])(
    "F-18 AC-002 disables it with the reason in words (%j)",
    (over, line, hint) => {
      render(show(counts(over)));
      expect(button().disabled).toBe(true);
      expect(screen.getByText(line)).toBeTruthy();
      if (hint !== null) expect(screen.getByText(hint)).toBeTruthy();
      const described = document.getElementById(
        button().getAttribute("aria-describedby") ?? "",
      );
      expect(described?.textContent).toContain(line);
      fireEvent.click(button());
      expect(screen.queryByRole("alertdialog")).toBeNull();
    },
  );

  it("F-18 AC-002 enables itself when the live counts become ready", () => {
    const view = render(show(counts({ ready: 24, processing: 1 })));
    expect(button().disabled).toBe(true);
    view.rerender(show(counts({})));
    expect(button().disabled).toBe(false);
  });

  it("F-18 AC-002 stays disabled when the publish facts are not available", () => {
    render(show(counts({}), null));
    expect(button().disabled).toBe(true);
    expect(screen.getByText(texts.blocked.unavailable)).toBeTruthy();
  });

  it("F-18 AC-003 confirms with the client, the count, the close date and the no-change rule", () => {
    render(show(counts({})));
    fireEvent.click(button());
    const dialog = screen.getByRole("alertdialog");
    expect(dialog.textContent).toContain("Publish this gallery?");
    expect(dialog.textContent).toContain("Client: Sam Ortiz (sam@example.com)");
    expect(dialog.textContent).toContain("25 photos");
    expect(dialog.textContent).toContain(
      "The gallery closes on Mar 3, 2027 (60 days).",
    );
    expect(dialog.textContent).toContain(
      "After publishing you cannot add or remove photos.",
    );
    expect(dialog.textContent).toContain("Language of the email: English");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("F-18 AC-003 publishes nothing when the confirmation is cancelled", () => {
    render(show(counts({})));
    fireEvent.click(button());
    fireEvent.click(screen.getByRole("button", { name: texts.dialog.cancel }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("F-18 AC-001 posts the publish and hands the result to the page", async () => {
    const value = {
      link: "https://x/gallery/t",
      password: "abc-def",
      closesAt: facts.closesAt,
      email: { state: "sent" },
    };
    fetchMock.mockResolvedValue({ ok: true, json: async () => value });
    render(show(counts({})));
    fireEvent.click(button());
    fireEvent.click(confirmButton());
    await waitFor(() => expect(onPublished).toHaveBeenCalledWith(value));
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/bookings/b1/gallery/publish",
      expect.objectContaining({ method: "POST" }),
    );
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it.each([
    ["not_publishable", texts.dialog.error.not_publishable],
    ["already_published", texts.dialog.error.already_published],
    ["not_configured", texts.dialog.error.not_configured],
    ["something_else", texts.dialog.error.failed],
  ])(
    "F-18 AC-002 shows a refusal (%s) inside the dialog",
    async (code, text) => {
      fetchMock.mockResolvedValue({
        ok: false,
        json: async () => ({ error: code }),
      });
      render(show(counts({})));
      fireEvent.click(button());
      fireEvent.click(confirmButton());
      expect(await screen.findByText(text)).toBeTruthy();
      expect(onPublished).not.toHaveBeenCalled();
    },
  );

  it("F-18 AC-001 shows the failure text when the call does not reach the server", async () => {
    fetchMock.mockRejectedValue(new Error("down"));
    render(show(counts({})));
    fireEvent.click(button());
    fireEvent.click(confirmButton());
    expect(await screen.findByText(texts.dialog.error.failed)).toBeTruthy();
  });
});
