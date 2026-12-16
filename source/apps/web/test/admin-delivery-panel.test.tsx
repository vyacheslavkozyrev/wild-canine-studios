import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DeliveryPanel,
  type DeliveryView,
} from "../components/admin/bookings/delivery-panel";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";

// The admin delivery panel (F-20 screens 09, 10 and 11).

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), refresh }),
}));

const texts = adminMessages.Admin.Bookings.delivery;
const fetchMock = vi.fn<typeof fetch>();

const ready: DeliveryView = {
  zipState: "ready",
  zipSizeBytes: 412 * 1024 * 1024,
  zipReadyAt: "2026-12-15T18:04:00.000Z",
  emailState: "sent",
  emailSentAt: "2026-12-15T18:03:00.000Z",
  queueConfigured: true,
  history: [
    { kind: "paid", at: "2026-12-15T18:03:00.000Z" },
    { kind: "zip_queued", at: "2026-12-15T18:03:00.000Z" },
    { kind: "zip_ready", at: "2026-12-15T18:04:00.000Z" },
  ],
};

function show(view: DeliveryView) {
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      <DeliveryPanel bookingId="b1" delivery={view} />
    </NextIntlClientProvider>,
  );
}

function reply(status: number, body: unknown) {
  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify(body), { status }),
  );
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  fetchMock.mockReset();
  refresh.mockReset();
  vi.unstubAllGlobals();
});

describe("F-20 admin delivery panel", () => {
  it("F-20 AC-023 a ready zip disables Build the zip with its reason", () => {
    show(ready);
    const button = screen.getByRole("button", { name: texts.rebuild.button });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(texts.rebuild.disabled)).toBeTruthy();
    expect(screen.getByText(texts.zip.states.ready)).toBeTruthy();
    expect(screen.getByText(/412 MB/)).toBeTruthy();
    expect(screen.getByText(/Zip ready/)).toBeTruthy();
  });

  it("F-20 AC-023 a failed zip shows its reason and Build again posts and refreshes", async () => {
    show({
      ...ready,
      zipState: "failed",
      zipReason: "original_missing",
      history: [
        {
          kind: "zip_failed",
          at: "2026-12-15T18:04:00.000Z",
          reason: "original_missing",
        },
      ],
    });
    expect(screen.getByText("reason: original_missing")).toBeTruthy();
    expect(screen.getByText(/Zip failed \(original_missing\)/)).toBeTruthy();
    reply(200, { status: "queued" });
    fireEvent.click(screen.getByRole("button", { name: texts.rebuild.again }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "/api/admin/bookings/b1/delivery/rebuild",
    );
    expect(screen.getByText(texts.rebuild.done)).toBeTruthy();
  });

  it("F-20 AC-023 a zip not started enables Build the zip and posts", async () => {
    show({ ...ready, zipState: "none", history: [] });
    const button = screen.getByRole("button", { name: texts.rebuild.button });
    expect((button as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByText(texts.rebuild.disabled)).toBeNull();
    reply(200, { status: "queued" });
    fireEvent.click(button);
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "/api/admin/bookings/b1/delivery/rebuild",
    );
  });

  it("F-20 AC-023 a refused rebuild shows its message and does not refresh", async () => {
    show({ ...ready, zipState: "failed", zipReason: "storage_error" });
    reply(409, { error: "not_failed" });
    fireEvent.click(screen.getByRole("button", { name: texts.rebuild.again }));
    await waitFor(() =>
      expect(screen.getByText(texts.rebuild.errors.not_failed)).toBeTruthy(),
    );
    expect(refresh).not.toHaveBeenCalled();
  });

  it("F-20 AC-029 Resend posts, shows the result and refreshes", async () => {
    show(ready);
    reply(200, { status: "sent" });
    fireEvent.click(screen.getByRole("button", { name: texts.resend.button }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "/api/admin/bookings/b1/delivery/resend-email",
    );
    expect(screen.getByText(texts.resend.done)).toBeTruthy();
  });

  it("F-20 AC-029 a not sent email shows the red banner with its reason; a 503 says email is not set up", async () => {
    show({ ...ready, emailState: "failed", emailReason: "not_configured" });
    expect(
      screen.getByText(
        /The delivery email was not sent \(reason: not_configured\)/,
      ),
    ).toBeTruthy();
    reply(503, { error: "not_configured" });
    fireEvent.click(screen.getByRole("button", { name: texts.resend.button }));
    await waitFor(() =>
      expect(screen.getByText(texts.resend.errors.not_configured)).toBeTruthy(),
    );
  });

  it("F-20 AC-046 a preparing zip with no queue shows the notice and the not started line", () => {
    show({
      ...ready,
      zipState: "preparing",
      zipReadyAt: undefined,
      zipSizeBytes: undefined,
      queueConfigured: false,
      history: [{ kind: "zip_queued", at: "2026-12-15T18:03:00.000Z" }],
    });
    expect(screen.getByText(texts.queueOff)).toBeTruthy();
    expect(
      screen.getByText(/Zip not started \(queue not set up\)/),
    ).toBeTruthy();
    expect(screen.getByText(texts.zip.queueOff)).toBeTruthy();
  });

  it("F-20 AC-046 a configured queue shows no notice", () => {
    show({ ...ready, zipState: "preparing" });
    expect(screen.queryByText(texts.queueOff)).toBeNull();
  });

  it("F-20 AC-029 a not yet sent email and a not started zip show neutral pills, not green", () => {
    show({
      ...ready,
      zipState: "none",
      emailState: undefined,
      emailSentAt: undefined,
      history: [],
    });
    for (const text of [texts.email.states.none, texts.zip.states.none]) {
      const pill = screen.getByText(text);
      expect(pill.className).not.toMatch(/ready|failed|preparing|undefined/);
    }
  });
});
