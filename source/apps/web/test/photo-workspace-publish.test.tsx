import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PhotoWorkspace } from "../components/admin/photos/photo-workspace";
import type { PhotoListData } from "../components/admin/photos/use-photo-refresh";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";

// The workspace reads the page again when publishing becomes possible (F-18 AC-001).

const refresh = vi.fn();
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), refresh }),
}));

const row = (id: string, state: "ready" | "failed") => ({
  id,
  fileName: `${id}.jpg`,
  sizeBytes: 1024,
  state,
  canRetry: false,
});
const page = (rows: ReturnType<typeof row>[]): PhotoListData => ({
  counts: {
    total: rows.length,
    ready: rows.filter((r) => r.state === "ready").length,
    processing: 0,
    uploading: 0,
    failed: rows.filter((r) => r.state === "failed").length,
  },
  rows,
});
const facts = {
  clientEmail: "sam@example.com",
  language: "en" as const,
  closesAt: "2027-03-04T05:59:59.999Z",
  windowDays: 60,
};
const show = (initial: PhotoListData, f?: typeof facts) => (
  <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
    <PhotoWorkspace
      bookingId="b1"
      initial={initial}
      clientName="Sam Ortiz"
      publishFacts={f}
    />
  </NextIntlClientProvider>
);

beforeEach(() => {
  refresh.mockReset();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: true,
      json: async () => page([row("p1", "ready")]),
    })),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("PhotoWorkspace publish facts", () => {
  it("F-18 AC-001 reads the page again once the live counts allow publishing and the facts are missing", async () => {
    render(show(page([row("p1", "ready"), row("p2", "failed")])));
    expect(refresh).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText("Remove p2.jpg"));
    const confirm = await screen.findByRole("button", {
      name: adminMessages.Admin.Photos.list.removeDialog.confirm,
    });
    fireEvent.click(confirm);
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  });

  it("F-18 AC-001 does not read the page again when the facts are already there", () => {
    render(show(page([row("p1", "ready")]), facts));
    expect(refresh).not.toHaveBeenCalled();
  });
});
