import { createMemoryRepositories, type Repositories } from "@wcs/server";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { getServerSession } from "next-auth/next";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import NewReferrerPage from "../app/admin/(frame)/referrals/new/page";
import * as referrersRoute from "../app/api/admin/referrals/route";
import { UnsavedChangesProvider } from "../components/admin/form/unsaved-changes";
import { addedReferrerPath } from "../components/admin/referrals/referral-paths";
import { REFERRERS_URL } from "../components/admin/referrals/referrer-form";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";
import { setContentRepositories } from "../site/content";

// Adding a referrer at `/admin/referrals/new` (F-13 screens 04 and 05).

const { push } = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  unstable_cache: (read: () => Promise<unknown>) => read,
}));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push, refresh: vi.fn() }),
}));

const texts = adminMessages.Admin;
const form = texts.Referrals.form;
const errors = form.errors;
const fetchMock = vi.fn<typeof fetch>();
let repositories: Repositories;

beforeEach(() => {
  vi.stubEnv("ADMIN_EMAIL", "owner@example.com");
  vi.stubEnv("AUTH_SECRET", "secret-value-for-tests-only-0123456789");
  vi.stubEnv("AUTH_GOOGLE_ID", "google-client-id-value");
  vi.stubEnv("AUTH_GOOGLE_SECRET", "google-client-secret-value");
  vi.stubEnv("AUTH_URL", "https://wildcaninestudios.com");
  // The guard writes NEXTAUTH_URL; undone after each test.
  vi.stubEnv("NEXTAUTH_URL", undefined);
  vi.mocked(getServerSession).mockResolvedValue({
    user: { email: "owner@example.com", name: "Google Name" },
    expires: "2027-01-01",
  });
  push.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  repositories = createMemoryRepositories();
  setContentRepositories(repositories);
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function show() {
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      <UnsavedChangesProvider>{await NewReferrerPage()}</UnsavedChangesProvider>
    </NextIntlClientProvider>,
  );
}

const input = (label: string) =>
  screen.getByLabelText(label) as HTMLInputElement;
const type = (label: string, value: string) =>
  fireEvent.change(input(label), { target: { value } });

function fill(
  values: Partial<Record<"name" | "contact" | "code" | "sharePercent", string>>,
) {
  const all = {
    name: "Happy Tails Shelter",
    contact: "hello@happytails.example",
    code: "happytails",
    sharePercent: "5",
    ...values,
  };
  for (const key of ["name", "contact", "code", "sharePercent"] as const) {
    type(form[key], all[key]);
  }
}

async function submit() {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: form.create }));
  });
}

/** The fetch goes to the real admin route, as the browser's would. */
function forwardToRoute() {
  fetchMock.mockImplementation((url, init) =>
    referrersRoute.POST(
      new Request(`https://wildcaninestudios.com${String(url)}`, {
        ...init,
        headers: {
          origin: "https://wildcaninestudios.com",
          "content-type": "application/json",
        },
      }),
      {},
    ),
  );
}

const stored = async () => {
  const all = await repositories.referrers.list();
  if (!all.ok) throw new Error("referrers");
  return all.value;
};

function promptsOnUnload(): boolean {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

describe("F-13 AC-012 the add form", () => {
  it("F-13 AC-012 shows labelled fields with their hints and Active ticked", async () => {
    await show();
    expect(screen.getByRole("form", { name: form.title })).toBeTruthy();
    for (const key of ["name", "contact", "code", "sharePercent"] as const) {
      expect(input(form[key]).value).toBe("");
    }
    expect(screen.getByText(form.codeHint)).toBeTruthy();
    expect(screen.getByText(form.shareHint)).toBeTruthy();
    expect(input(form.active).checked).toBe(true);
  });

  it("F-13 AC-012 saves a valid referrer and opens its page", async () => {
    forwardToRoute();
    await show();
    fill({});
    await submit();
    expect(fetchMock.mock.calls[0]?.[0]).toBe(REFERRERS_URL);
    const all = await stored();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({
      name: "Happy Tails Shelter",
      code: "HAPPYTAILS",
      sharePercent: 5,
      active: true,
    });
    expect(push).toHaveBeenCalledWith(addedReferrerPath(all[0]?.id ?? ""));
  });

  it("F-13 AC-012 saves a turned-off referrer", async () => {
    forwardToRoute();
    await show();
    fill({});
    fireEvent.click(input(form.active));
    await submit();
    expect((await stored())[0]?.active).toBe(false);
  });
});

describe("F-13 AC-013 a refused value", () => {
  it.each([
    ["name", { name: "" }, errors.nameRequired],
    ["contact", { contact: " " }, errors.contactRequired],
    ["code", { code: "" }, errors.codeInvalid],
    ["code", { code: "a b" }, errors.codeInvalid],
    ["sharePercent", { sharePercent: "120" }, errors.sharePercent],
    ["sharePercent", { sharePercent: "" }, errors.sharePercent],
    ["sharePercent", { sharePercent: "5.5" }, errors.sharePercent],
  ] as const)(
    "F-13 AC-013 shows the %s message by its field, keeps the values, focuses it and saves nothing",
    async (key, values, message) => {
      forwardToRoute();
      await show();
      fill(values);
      await submit();
      const control = input(form[key]);
      expect(screen.getByText(message)).toBeTruthy();
      expect(control.getAttribute("aria-invalid")).toBe("true");
      const described = control.getAttribute("aria-describedby") ?? "";
      expect(
        described
          .split(" ")
          .some((id) => document.getElementById(id)?.textContent === message),
      ).toBe(true);
      expect(document.activeElement).toBe(control);
      expect(control.value).toBe(Object.values(values)[0]);
      expect(input(form.contact).value).toBe(
        key === "contact" ? " " : "hello@happytails.example",
      );
      expect(await stored()).toHaveLength(0);
      expect(push).not.toHaveBeenCalled();
    },
  );

  it("F-13 AC-013 shows the duplicate message without saying whose code it is", async () => {
    forwardToRoute();
    await repositories.referrers.put({
      id: "r1",
      type: "referrer",
      name: "Someone Else",
      contact: "else@example.com",
      code: "GROOMER-10",
      sharePercent: 5,
      active: true,
      updatedAt: "2026-12-01T00:00:00.000Z",
    });
    await show();
    fill({ code: "groomer-10" });
    await submit();
    expect(screen.getByText(errors.codeDuplicate)).toBeTruthy();
    expect(document.body.textContent).not.toContain("Someone Else");
    expect(document.activeElement).toBe(input(form.code));
    expect(await stored()).toHaveLength(1);
  });

  it("F-13 AC-013 names the wrong field in the summary", async () => {
    forwardToRoute();
    await show();
    fill({ name: "" });
    await submit();
    expect(screen.getByText(`Please fix 1 field: ${form.name}.`)).toBeTruthy();
  });
});

describe("F-13 AC-015 saving and a failed save", () => {
  it("F-13 AC-015 shows Saving… and disables the button while the request runs", async () => {
    let finish: (response: Response) => void = () => undefined;
    fetchMock.mockReturnValue(
      new Promise<Response>((resolve) => {
        finish = resolve;
      }),
    );
    await show();
    fill({});
    await submit();
    const button = screen.getByRole("button", {
      name: texts.Form.saving,
    }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    await act(async () => {
      finish(Response.json({ id: "r9" }));
    });
    expect(push).toHaveBeenCalledWith(addedReferrerPath("r9"));
  });

  it("F-13 AC-015 shows Couldn't save, keeping the values, when the request fails", async () => {
    fetchMock.mockRejectedValue(new Error("offline"));
    await show();
    fill({});
    await submit();
    expect(screen.getByText(texts.Form.failed)).toBeTruthy();
    expect(input(form.name).value).toBe("Happy Tails Shelter");
    expect(input(form.code).value).toBe("happytails");
    expect(push).not.toHaveBeenCalled();
    expect(
      (screen.getByRole("button", { name: form.create }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);
  });
});

describe("F-13 AC-016 the leave warning", () => {
  it("F-13 AC-016 prompts on unload only while the form has edits", async () => {
    await show();
    expect(promptsOnUnload()).toBe(false);
    type(form.name, "H");
    expect(promptsOnUnload()).toBe(true);
    type(form.name, "");
    expect(promptsOnUnload()).toBe(false);
    fireEvent.click(input(form.active));
    expect(promptsOnUnload()).toBe(true);
  });

  it("F-13 AC-016 asks before leaving through ← Referrals with edits and not without", async () => {
    await show();
    const back = screen.getByRole("link", { name: form.back });
    fireEvent.click(back);
    expect(screen.queryByText(texts.Unsaved.title)).toBeNull();
    type(form.name, "H");
    fireEvent.click(back);
    expect(screen.getByText(texts.Unsaved.title)).toBeTruthy();
  });
});
