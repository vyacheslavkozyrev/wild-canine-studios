import {
  createMemoryRepositories,
  HOLIDAY_TAG,
  type Repositories,
} from "@wcs/server";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { getServerSession } from "next-auth/next";
import { revalidateTag } from "next/cache";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import NewHolidayPage from "../app/admin/(frame)/holidays/new/page";
import * as holidaysRoute from "../app/api/admin/holidays/route";
import { UnsavedChangesProvider } from "../components/admin/form/unsaved-changes";
import { HOLIDAYS_URL } from "../components/admin/holidays/holiday-form";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";
import { setContentRepositories } from "../site/content";

// Adding a holiday date at `/admin/holidays/new` (F-12 screens 04, 05 and 09).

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
const form = texts.Holidays.form;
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
  vi.mocked(revalidateTag).mockClear();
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

function show(page: ReactNode) {
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      <UnsavedChangesProvider>{page}</UnsavedChangesProvider>
    </NextIntlClientProvider>,
  );
}

async function renderNew() {
  show(await NewHolidayPage());
}

const field = (label: string) =>
  screen.getByLabelText(label) as HTMLInputElement;

function type(label: string, value: string) {
  fireEvent.change(field(label), { target: { value } });
}

/** The fields of window `n` (from 1), found inside its group. */
const windowGroup = (n: number) =>
  within(
    screen.getByRole("group", { name: form.window.replace("{n}", `${n}`) }),
  );
const windowField = (n: number, label: string) =>
  windowGroup(n).getByLabelText(label) as HTMLInputElement;

function typeWindow(n: number, startTime: string, endTime: string) {
  fireEvent.change(windowField(n, form.startTime), {
    target: { value: startTime },
  });
  fireEvent.change(windowField(n, form.endTime), {
    target: { value: endTime },
  });
}

const addWindow = () =>
  fireEvent.click(screen.getByRole("button", { name: form.addWindow }));

/** The example of the stories: Dec 12 with two windows, delivery Dec 19. */
function typeLaunch(overrides: Record<string, string> = {}) {
  const typed = {
    [form.date]: "2026-12-12",
    [form.deliveryDate]: "2026-12-19",
    ...overrides,
  };
  for (const [label, value] of Object.entries(typed)) type(label, value);
  typeWindow(1, "10:00", "10:30");
  addWindow();
  typeWindow(2, "11:00", "11:45");
}

const windowValues = () =>
  screen
    .getAllByRole("group")
    .flatMap((_, i) => [
      windowField(i + 1, form.startTime).value,
      windowField(i + 1, form.endTime).value,
    ]);

const values = () => [
  field(form.date).value,
  field(form.deliveryDate).value,
  ...windowValues(),
];

async function submit() {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: form.create }));
  });
}

/** The fetch goes to the real admin route, as the browser's would. */
function forwardToRoute() {
  fetchMock.mockImplementation((url, init) =>
    holidaysRoute.POST(
      new Request(`https://wildcaninestudios.com${String(url)}`, {
        ...init,
        headers: {
          origin: "https://wildcaninestudios.com",
          "content-type": "application/json",
        },
      }),
      { params: Promise.resolve({}) },
    ),
  );
}

async function storedDates() {
  const stored = await repositories.holidayDates.list();
  if (!stored.ok) throw new Error("no holiday dates");
  return stored.value;
}

/** The texts an element's `aria-describedby` names. */
const description = (element: HTMLElement) =>
  (element.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent);

describe("F-12 AC-010 the add form", () => {
  it("F-12 AC-010 shows labelled empty fields, one empty window without Remove, Add a window and Published unticked", async () => {
    await renderNew();
    expect(
      screen.getByRole("heading", { level: 1, name: texts.Holidays.addTitle }),
    ).toBeTruthy();
    expect(
      screen.getByRole("navigation", { name: texts.Holidays.breadcrumb })
        .textContent,
    ).toBe(`${texts.Sections.holidays}›${texts.Holidays.new}`);
    expect(values()).toEqual(["", "", "", ""]);
    expect(screen.getAllByRole("group")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: /^Remove/ })).toBeNull();
    expect(screen.getByRole("button", { name: form.addWindow })).toBeTruthy();
    expect(field(form.published).type).toBe("checkbox");
    expect(field(form.published).checked).toBe(false);
    expect(description(field(form.date))).toEqual([form.dateHint]);
    expect(description(windowField(1, form.startTime))).toEqual([
      form.timeHint,
    ]);
    expect(screen.getByRole("button", { name: form.create })).toBeTruthy();
  });

  it("F-12 AC-010 shows each window's length as text and the sessions of the valid windows, updated as typed", async () => {
    await renderNew();
    expect(screen.queryByText(/sessions?:/)).toBeNull();
    fireEvent.change(windowField(1, form.startTime), {
      target: { value: "10:00" },
    });
    expect(screen.queryByText(/sessions?:/)).toBeNull();
    typeWindow(1, "10:00", "10:30");
    expect(screen.getByText("30 minutes")).toBeTruthy();
    expect(screen.getByText("1 session: 10:00–10:30")).toBeTruthy();
    addWindow();
    typeWindow(2, "11:00", "11:45");
    expect(screen.getByText("45 minutes")).toBeTruthy();
    expect(
      screen.getByText("2 sessions: 10:00–10:30, 11:00–11:45"),
    ).toBeTruthy();
    typeWindow(2, "11:00", "10:00");
    expect(screen.getByText("1 session: 10:00–10:30")).toBeTruthy();
    typeWindow(2, "25:00", "26:00");
    expect(screen.getByText("1 session: 10:00–10:30")).toBeTruthy();
    typeWindow(1, "", "");
    expect(screen.queryByText(/sessions?:/)).toBeNull();
  });

  it("F-12 AC-010 Add a window adds a window with focus on its start time and shows Remove on every window", async () => {
    await renderNew();
    addWindow();
    expect(screen.getAllByRole("group")).toHaveLength(2);
    expect(document.activeElement).toBe(windowField(2, form.startTime));
    expect(
      screen.getByRole("button", { name: "Remove window 1" }).textContent,
    ).toBe(form.remove);
    expect(
      screen.getByRole("button", { name: "Remove window 2" }),
    ).toBeTruthy();
  });

  it("F-12 AC-010 Remove drops that window and its Remove disappears with the last one left", async () => {
    await renderNew();
    typeWindow(1, "10:00", "10:30");
    addWindow();
    typeWindow(2, "11:00", "11:45");
    fireEvent.click(screen.getByRole("button", { name: "Remove window 1" }));
    expect(windowValues()).toEqual(["11:00", "11:45"]);
    expect(screen.queryByRole("button", { name: /^Remove/ })).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: form.addWindow }),
    );
  });
});

describe("F-12 AC-011 adding a holiday date", () => {
  it("F-12 AC-011 posts the form, stores the date with its free session and opens its page", async () => {
    forwardToRoute();
    await renderNew();
    typeLaunch();
    await submit();
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(HOLIDAYS_URL);
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({
      date: "2026-12-12",
      deliveryDate: "2026-12-19",
      windows: [
        { startTime: "10:00", endTime: "10:30" },
        { startTime: "11:00", endTime: "11:45" },
      ],
      published: false,
    });
    const stored = await storedDates();
    expect(stored).toHaveLength(1);
    const [saved] = stored;
    expect(saved?.slots.map((s) => [s.startTime, s.endTime, s.status])).toEqual(
      [
        ["10:00", "10:30", "free"],
        ["11:00", "11:45", "free"],
      ],
    );
    expect(saved?.published).toBe(false);
    expect(vi.mocked(revalidateTag)).toHaveBeenCalledWith(HOLIDAY_TAG, {
      expire: 0,
    });
    expect(push).toHaveBeenCalledWith(
      `/admin/holidays/${encodeURIComponent(saved?.id ?? "")}?added=1`,
    );
  });

  it("F-12 AC-011 saves Published when it is ticked", async () => {
    forwardToRoute();
    await renderNew();
    typeLaunch();
    fireEvent.click(field(form.published));
    await submit();
    expect((await storedDates())[0]?.published).toBe(true);
  });

  it("F-12 AC-011 a second click after the date was added posts nothing", async () => {
    forwardToRoute();
    await renderNew();
    typeLaunch();
    await submit();
    await submit();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await storedDates()).toHaveLength(1);
  });
});

describe("F-12 AC-012 a refused holiday date", () => {
  it("F-12 AC-012 shows a taken day next to the date, focuses it, keeps the typed values and saves nothing", async () => {
    forwardToRoute();
    await renderNew();
    typeLaunch();
    await submit();
    push.mockReset();
    cleanup();
    await renderNew();
    typeLaunch();
    await submit();
    const date = field(form.date);
    expect(date.getAttribute("aria-invalid")).toBe("true");
    expect(description(date)).toContain(errors.dateTaken);
    expect(document.activeElement).toBe(date);
    expect(screen.getByRole("alert").textContent).toBe(
      `Please fix 1 field: ${form.date}.`,
    );
    expect(values()).toEqual([
      "2026-12-12",
      "2026-12-19",
      "10:00",
      "10:30",
      "11:00",
      "11:45",
    ]);
    expect(await storedDates()).toHaveLength(1);
    expect(push).not.toHaveBeenCalled();
  });

  it.each([
    [form.date, "", errors.date],
    [form.date, "2026-02-30", errors.date],
    [form.deliveryDate, "", errors.deliveryDate],
    [form.deliveryDate, "2026-12-04", errors.deliveryBeforeDate],
  ])(
    'F-12 AC-012 %s "%s" is refused next to its field and nothing is saved',
    async (label, typed, message) => {
      forwardToRoute();
      await renderNew();
      typeLaunch({ [label]: typed });
      await submit();
      const input = field(label);
      expect(input.getAttribute("aria-invalid")).toBe("true");
      expect(description(input)).toContain(message);
      expect(document.activeElement).toBe(input);
      expect(input.value).toBe(typed);
      expect(await storedDates()).toEqual([]);
      expect(revalidateTag).not.toHaveBeenCalled();
      expect(push).not.toHaveBeenCalled();
    },
  );

  it.each([
    [1, form.startTime, "", errors.time],
    [1, form.startTime, "25:00", errors.time],
    [2, form.endTime, "", errors.time],
    [2, form.endTime, "11:00", errors.endBeforeStart],
    [2, form.endTime, "10:45", errors.endBeforeStart],
  ])(
    'F-12 AC-012 window %i %s "%s" is refused inside that window and nothing is saved',
    async (n, label, typed, message) => {
      forwardToRoute();
      await renderNew();
      typeLaunch();
      fireEvent.change(windowField(n, label), { target: { value: typed } });
      await submit();
      const input = windowField(n, label);
      expect(input.getAttribute("aria-invalid")).toBe("true");
      expect(description(input)).toContain(message);
      expect(document.activeElement).toBe(input);
      expect(input.value).toBe(typed);
      expect(windowGroup(n === 1 ? 2 : 1).queryByText(message)).toBeNull();
      expect(await storedDates()).toEqual([]);
      expect(push).not.toHaveBeenCalled();
    },
  );

  it("F-12 AC-012 a window that overlaps another says which, inside that window", async () => {
    forwardToRoute();
    await renderNew();
    typeLaunch();
    typeWindow(2, "10:15", "11:00");
    await submit();
    const input = windowField(2, form.startTime);
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(description(input)).toContain("This window overlaps window 1.");
    expect(document.activeElement).toBe(input);
    expect(screen.getByRole("alert").textContent).toBe(
      "Please fix 1 field: Window 2 start time.",
    );
    expect(await storedDates()).toEqual([]);
  });

  it("F-12 AC-012 focus goes to the field core refuses first, the summary names it and the typed values stay", async () => {
    forwardToRoute();
    await renderNew();
    typeLaunch({ [form.deliveryDate]: "2026-12-01" });
    typeWindow(2, "11:00", "10:45");
    await submit();
    const end = windowField(2, form.endTime);
    expect(document.activeElement).toBe(end);
    expect(description(end)).toContain(errors.endBeforeStart);
    expect(screen.getByRole("alert").textContent).toBe(
      "Please fix 1 field: Window 2 end time.",
    );
    expect(values()).toEqual([
      "2026-12-12",
      "2026-12-01",
      "10:00",
      "10:30",
      "11:00",
      "10:45",
    ]);
    typeWindow(2, "11:00", "11:45");
    await submit();
    expect(document.activeElement).toBe(field(form.deliveryDate));
    expect(description(field(form.deliveryDate))).toContain(
      errors.deliveryBeforeDate,
    );
  });
});

describe("F-12 AC-014 a failed save", () => {
  it('F-12 AC-014 shows "Couldn\'t save…" above the button, keeps the typed values and enables Save again', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({ error: "unavailable" }, { status: 503 }),
    );
    await renderNew();
    typeLaunch();
    await submit();
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toBe(texts.Form.failed);
    const button = screen.getByRole("button", { name: form.create });
    expect(
      alert.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect((button as HTMLButtonElement).disabled).toBe(false);
    expect(values()).toEqual([
      "2026-12-12",
      "2026-12-19",
      "10:00",
      "10:30",
      "11:00",
      "11:45",
    ]);
    expect(push).not.toHaveBeenCalled();
  });

  it('F-12 AC-014 while a save runs the button is disabled and says "Saving…"', async () => {
    fetchMock.mockReturnValue(new Promise(() => undefined));
    await renderNew();
    typeLaunch();
    await submit();
    const button = screen.getByRole("button", {
      name: texts.Form.saving,
    }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });
});

describe("F-12 AC-015 leaving the add form", () => {
  it('F-12 AC-015 "← Holiday dates" asks only once something is typed', async () => {
    await renderNew();
    const back = screen.getByRole("link", { name: form.back });
    expect(back.getAttribute("href")).toBe("/admin/holidays");
    fireEvent.click(back);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    type(form.date, "2026-12-12");
    fireEvent.click(back);
    expect(screen.getByRole("alertdialog").textContent).toContain(
      texts.Unsaved.title,
    );
    fireEvent.click(screen.getByRole("button", { name: texts.Unsaved.stay }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(field(form.date).value).toBe("2026-12-12");
  });

  it("F-12 AC-015 ticking Published asks before the breadcrumb leaves", async () => {
    await renderNew();
    fireEvent.click(field(form.published));
    fireEvent.click(
      screen.getByRole("link", { name: texts.Sections.holidays }),
    );
    expect(screen.getByRole("alertdialog")).toBeTruthy();
  });

  it("F-12 AC-015 closing or reloading the tab triggers the browser's prompt only while edits are unsaved", async () => {
    forwardToRoute();
    const unload = () => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    await renderNew();
    expect(unload()).toBe(false);
    typeLaunch();
    expect(unload()).toBe(true);
  });
});
