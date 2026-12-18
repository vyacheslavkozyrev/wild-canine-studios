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
  ReviewInvitationPanel,
  type InvitationData,
} from "../components/admin/photos/review-invitation-panel";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";

// The review invitation panel of the Photos page (F-22 screen 15).

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), refresh }),
}));

const texts = adminMessages.Admin.Photos.reviewInvitation;
const fetchMock = vi.fn<typeof fetch>();

function show(invitation: InvitationData, closesAt?: string) {
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      <ReviewInvitationPanel
        bookingId="b1"
        invitation={invitation}
        closesAt={closesAt}
      />
    </NextIntlClientProvider>,
  );
}

function reply(status: number, body: unknown) {
  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify(body), { status }),
  );
}

const button = () =>
  screen.getByRole("button", { name: texts.resend }) as HTMLButtonElement;

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  fetchMock.mockReset();
  refresh.mockReset();
  vi.unstubAllGlobals();
});

describe("F-22 review invitation panel", () => {
  it("F-22 AC-003 no invitation yet: Resend is enabled and creates it", async () => {
    show({ status: "none", canResend: true });
    expect(screen.getByText(texts.states.none)).toBeTruthy();
    reply(200, { status: "sent" });
    fireEvent.click(button());
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(screen.getByText(texts.result.sent)).toBeTruthy();
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "/api/admin/bookings/b1/review-invitation/resend",
    );
  });

  it("F-22 AC-003 an invited and sent invitation shows its date and the close date", () => {
    show(
      {
        status: "invited",
        sentAt: "2026-12-16T18:00:00.000Z",
        canResend: true,
      },
      "2027-02-12T06:00:00.000Z",
    );
    expect(screen.getByText(texts.states.sent)).toBeTruthy();
    expect(screen.getByText(/Invited Dec 16, 2026/)).toBeTruthy();
    expect(screen.getByText(/until Feb 12, 2027/)).toBeTruthy();
    expect(button().disabled).toBe(false);
  });

  it("F-22 AC-003 a failed send shows the reason code with Resend enabled", () => {
    show({
      status: "invited",
      failureCode: "not_configured",
      canResend: true,
    });
    expect(screen.getByText(texts.states.notSent)).toBeTruthy();
    expect(screen.getByText(/not_configured/)).toBeTruthy();
    expect(button().disabled).toBe(false);
  });

  it.each(["submitted", "published", "removed"] as const)(
    "F-22 AC-005 a %s review disables Resend with its reason",
    (status) => {
      show({ status, canResend: false });
      expect(button().disabled).toBe(true);
      expect(screen.getByText(texts.disabled)).toBeTruthy();
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("F-22 AC-003 a submitted review shows the date it was submitted", () => {
    show({
      status: "submitted",
      submittedAt: "2026-12-18T20:00:00.000Z",
      canResend: false,
    });
    expect(screen.getByText(/Review submitted Dec 18, 2026/)).toBeTruthy();
  });

  it("F-22 AC-005 a resend that fails shows its code and refreshes", async () => {
    show({ status: "invited", canResend: true });
    reply(200, { status: "failed", reason: "send_failed" });
    fireEvent.click(button());
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(screen.getByText(/send_failed/)).toBeTruthy();
  });

  it("F-22 AC-005 a refused resend (409) says nothing is left to resend", async () => {
    show({ status: "invited", canResend: true });
    reply(409, { error: "transition_not_allowed" });
    fireEvent.click(button());
    await waitFor(() =>
      expect(
        screen.getByText(texts.result.transition_not_allowed),
      ).toBeTruthy(),
    );
  });

  it("F-22 AC-005 a network failure is reported and never throws", async () => {
    show({ status: "invited", canResend: true });
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    fireEvent.click(button());
    await waitFor(() =>
      expect(screen.getByText(texts.result.unavailable)).toBeTruthy(),
    );
  });
});
