import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReviewActions } from "../components/admin/reviews/review-actions";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";

// The review confirmations (F-22 screens 12, 13; AC-024, AC-029).

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockResolvedValue(Response.json({ status: "ok" }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  refresh.mockReset();
});

function renderActions() {
  return render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      <ReviewActions
        id="r1"
        name="Pat R."
        summary="Pat R. · 1 star · Dec 17, 2026"
        canPublish
      />
    </NextIntlClientProvider>,
  );
}

describe("F-22 AC-024 publish dialog", () => {
  it("F-22 AC-024 opens, names the review, and Cancel sends nothing", () => {
    renderActions();
    fireEvent.click(screen.getByRole("button", { name: /Publish the review/ }));
    expect(screen.getByRole("alertdialog").textContent).toContain(
      "Pat R. · 1 star · Dec 17, 2026",
    );
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("F-22 AC-024 Escape closes it", () => {
    renderActions();
    fireEvent.click(screen.getByRole("button", { name: /Publish the review/ }));
    fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Escape" });
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("F-22 AC-024 publishes once on a double click and refreshes the list", async () => {
    renderActions();
    fireEvent.click(screen.getByRole("button", { name: /Publish the review/ }));
    const confirm = screen.getByRole("button", { name: "Publish" });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/admin/reviews/r1/publish");
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("F-22 AC-024 shows a refusal in the dialog and keeps it open", async () => {
    fetchMock.mockResolvedValue(
      Response.json({ error: "transition_not_allowed" }, { status: 409 }),
    );
    renderActions();
    fireEvent.click(screen.getByRole("button", { name: /Publish the review/ }));
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "already changed",
    );
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("F-22 AC-024 AC-029 remove dialog", () => {
  function open() {
    renderActions();
    fireEvent.click(screen.getByRole("button", { name: /Remove the review/ }));
  }

  it("F-22 AC-029 offers the five reasons and keeps Remove off with its reason", () => {
    open();
    expect(
      screen.getAllByRole("radio").map((r) => r.parentElement?.textContent),
    ).toEqual([
      "Spam",
      "Abuse",
      "Threats",
      "Private information",
      "Not about the studio's services",
    ]);
    const remove = screen.getByRole("button", {
      name: "Remove review",
    }) as HTMLButtonElement;
    expect(remove.disabled).toBe(true);
    expect(
      screen.getByText("Remove is off until you choose a reason."),
    ).toBeDefined();
    fireEvent.click(remove);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("F-22 AC-024 sends the chosen reason once and refreshes", async () => {
    open();
    fireEvent.click(screen.getByRole("radio", { name: "Spam" }));
    const remove = screen.getByRole("button", { name: "Remove review" });
    expect((remove as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByText(/Remove is off/)).toBeNull();
    fireEvent.click(remove);
    fireEvent.click(remove);
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/admin/reviews/r1/remove");
    expect(init.body).toBe(JSON.stringify({ reason: "spam" }));
  });

  it("F-22 AC-024 shows a network failure in the dialog", async () => {
    fetchMock.mockRejectedValue(new Error("offline"));
    open();
    fireEvent.click(screen.getByRole("radio", { name: "Abuse" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove review" }));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "not saved",
    );
    expect(screen.getByRole("alertdialog")).toBeDefined();
  });
});
