import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PasswordForm } from "../components/gallery/password-form";
import { messageAt, renderInLocale } from "./intl-helpers";

// The password form (F-18 screens 08 to 10; AC-011, AC-013, AC-019, AC-023): a labelled
// field, the error announced and focused, the lock with the time left, no password in the
// address.

const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  router.refresh.mockReset();
  fetchMock.mockReset();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const text = (locale: string, key: string) =>
  String(messageAt(locale, `Gallery.form.${key}`));

function answer(status: number, body: unknown) {
  fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status }));
}

async function submit(password = "Biscuit") {
  const field = screen.getByLabelText(text("en", "label")) as HTMLInputElement;
  fireEvent.change(field, { target: { value: password } });
  fireEvent.click(screen.getByRole("button", { name: text("en", "submit") }));
}

describe("F-18 the password form", () => {
  it("F-18 AC-013 a labelled password field, no password in the address", async () => {
    renderInLocale("en", <PasswordForm token="tok/1" email="s@example.com" />);
    const field = screen.getByLabelText(text("en", "label"));
    expect(field.getAttribute("type")).toBe("password");
    expect(field.getAttribute("aria-describedby")).toBeTruthy();
    answer(200, { status: "opened" });
    await submit("Secret One");
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/gallery/tok%2F1/open");
    expect(url).not.toMatch(/Secret/);
    expect(init.method).toBe("POST");
    expect(init.body).toBe(JSON.stringify({ password: "Secret One" }));
  });

  it("F-18 AC-013 a wrong password is announced with the tries left and the field takes the focus", async () => {
    renderInLocale("en", <PasswordForm token="t" />);
    answer(401, { error: "wrong_password", triesLeft: 3 });
    await submit();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("That password is not right.");
    expect(alert.textContent).toContain("Tries left: 3.");
    const field = screen.getByLabelText(text("en", "label"));
    expect(field.getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(field);
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("F-18 AC-013 the Spanish form says the tries left in Spanish", async () => {
    renderInLocale("es", <PasswordForm token="t" />);
    answer(401, { error: "wrong_password", triesLeft: 1 });
    const field = screen.getByLabelText(text("es", "label"));
    fireEvent.change(field, { target: { value: "x" } });
    fireEvent.click(screen.getByRole("button", { name: text("es", "submit") }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Intentos restantes: 1.");
  });

  it("F-18 AC-019 after a 429 the form is disabled, the time left is announced and the notice has the focus", async () => {
    renderInLocale("en", <PasswordForm token="t" email="s@example.com" />);
    answer(429, { error: "locked", retryAfterSeconds: 720 });
    await submit();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Please try again in 12 minutes.");
    expect(document.activeElement).toBe(alert);
    expect(
      (screen.getByLabelText(text("en", "label")) as HTMLInputElement).disabled,
    ).toBe(true);
    expect(
      (
        screen.getByRole("button", {
          name: text("en", "submit"),
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(
      screen.getByRole("heading", { level: 1, name: "Too many tries" }),
    ).toBeTruthy();
    expect(screen.getByText(/Try again after .*s@example.com/)).toBeTruthy();
  });

  it("F-18 AC-019 a lock without a studio email still shows when to try again", async () => {
    renderInLocale("en", <PasswordForm token="t" />);
    answer(429, { error: "locked", retryAfterSeconds: 30 });
    await submit();
    expect((await screen.findByRole("alert")).textContent).toContain(
      "1 minute",
    );
    expect(screen.getByText(/^Try again after .*\.$/)).toBeTruthy();
  });

  it("F-18 AC-016 a closed answer refreshes the page, which then shows the closed notice", async () => {
    renderInLocale("en", <PasswordForm token="t" />);
    answer(410, { error: "closed", language: "en", closesAt: "x" });
    await submit();
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
  });

  it.each([
    [503, { error: "unavailable" }],
    [500, {}],
  ])("F-18 AC-013 a %s answer says to try again", async (status, body) => {
    renderInLocale("en", <PasswordForm token="t" />);
    answer(status, body);
    await submit();
    expect((await screen.findByRole("alert")).textContent).toContain(
      text("en", "unavailable"),
    );
  });

  it("F-18 AC-013 a network failure says to try again", async () => {
    renderInLocale("en", <PasswordForm token="t" />);
    fetchMock.mockRejectedValue(new Error("offline"));
    await submit();
    expect((await screen.findByRole("alert")).textContent).toContain(
      text("en", "unavailable"),
    );
  });

  it("F-18 AC-013 an empty password is refused without a request", async () => {
    renderInLocale("en", <PasswordForm token="t" />);
    await submit("   ");
    expect((await screen.findByRole("alert")).textContent).toContain(
      text("en", "empty"),
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
