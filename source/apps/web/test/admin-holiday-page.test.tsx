import {
  buildHolidayDate,
  setSlotStatus,
  type HolidayDateDocument,
} from "@wcs/core";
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
import HolidayDatePage from "../app/admin/(frame)/holidays/[id]/page";
import * as dateRoute from "../app/api/admin/holidays/[id]/route";
import { UnsavedChangesProvider } from "../components/admin/form/unsaved-changes";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";
import { setContentRepositories } from "../site/content";

// A holiday date's page at `/admin/holidays/<id>` (F-12 screens 06 and 07).

const { push, notFound } = vi.hoisted(() => ({
  push: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  unstable_cache: (read: () => Promise<unknown>) => read,
}));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push, refresh: vi.fn() }),
  notFound,
}));

const texts = adminMessages.Admin;
const form = texts.Holidays.form;
const fetchMock = vi.fn<typeof fetch>();
let repositories: Repositories;

beforeEach(() => {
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

const WINDOWS = [
  { startTime: "10:00", endTime: "10:30" },
  { startTime: "11:00", endTime: "11:45" },
];

async function store(
  statuses: Record<string, "held" | "booked" | "closed"> = {},
  published = true,
): Promise<HolidayDateDocument> {
  const built = buildHolidayDate({
    id: "hd-1",
    date: "2026-12-05",
    deliveryDate: "2026-12-19",
    windows: WINDOWS,
    published,
  });
  if (!built.ok) throw new Error("no holiday date");
  let date = built.value;
  for (const [start, status] of Object.entries(statuses)) {
    // A slot is booked only from held.
    for (const step of status === "booked" ? ["held", "booked"] : [status]) {
      const changed = setSlotStatus(date, start, step as "held");
      if (!changed.ok) throw new Error("no slot");
      date = changed.value;
    }
  }
  const document: HolidayDateDocument = {
    ...date,
    type: "holidayDate",
    version: 0,
    updatedAt: "2026-12-01T00:00:00.000Z",
  };
  await repositories.holidayDates.put(document);
  return document;
}

async function renderPage(added = false, id = "hd-1") {
  const page = await HolidayDatePage({
    params: Promise.resolve({ id }),
    searchParams: Promise.resolve(added ? { added: "1" } : {}),
  });
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      <UnsavedChangesProvider>{page as ReactNode}</UnsavedChangesProvider>
    </NextIntlClientProvider>,
  );
}

const field = (label: string) =>
  screen.getByLabelText(label) as HTMLInputElement;
const type = (label: string, value: string) =>
  fireEvent.change(field(label), { target: { value } });
const windowGroup = (n: number) =>
  within(
    screen.getByRole("group", { name: form.window.replace("{n}", `${n}`) }),
  );
const windowField = (n: number, label: string) =>
  windowGroup(n).getByLabelText(label) as HTMLInputElement;
const typeWindow = (n: number, label: string, value: string) =>
  fireEvent.change(windowField(n, label), { target: { value } });
const removeButton = (n: number) =>
  screen.getByRole("button", { name: `Remove window ${n}` });

async function save() {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: texts.Form.save }));
  });
}

function forwardToRoute() {
  fetchMock.mockImplementation((url, init) =>
    dateRoute.PUT(
      new Request(`https://wildcaninestudios.com${String(url)}`, {
        ...init,
        headers: {
          origin: "https://wildcaninestudios.com",
          "content-type": "application/json",
        },
      }),
      { params: Promise.resolve({ id: "hd-1" }) },
    ),
  );
}

const slotTexts = () =>
  screen
    .getAllByRole("listitem")
    .map((item) =>
      [...item.querySelectorAll("span")].map((s) => s.textContent).join(""),
    );

async function stored() {
  const found = await repositories.holidayDates.get("hd-1");
  if (!found.ok || found.value === null) throw new Error("no date");
  return found.value;
}

describe("F-12 AC-008 the sessions of a date", () => {
  it("F-12 AC-008 shows the date, the form filled and the sessions in time order with their state as text", async () => {
    await store({ "11:00": "closed" });
    await renderPage();
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Saturday, Dec 5, 2026",
      }),
    ).toBeTruthy();
    expect(
      screen.getByRole("navigation", { name: texts.Holidays.breadcrumb })
        .textContent,
    ).toBe(`${texts.Sections.holidays}›Dec 5`);
    expect(slotTexts()).toEqual([
      "10:00 AM – 10:30 AMFree",
      "11:00 AM – 11:45 AMClosed",
    ]);
  });

  it("F-12 AC-008 fills the form with the stored date and its windows", async () => {
    await store({ "11:00": "closed" });
    await renderPage();
    expect(field(form.date).value).toBe("2026-12-05");
    expect(field(form.deliveryDate).value).toBe("2026-12-19");
    expect(windowField(1, form.startTime).value).toBe("10:00");
    expect(windowField(1, form.endTime).value).toBe("10:30");
    expect(windowField(2, form.startTime).value).toBe("11:00");
    expect(windowField(2, form.endTime).value).toBe("11:45");
    expect(windowGroup(1).getByText("30 minutes")).toBeTruthy();
    expect(windowGroup(2).getByText("45 minutes")).toBeTruthy();
    expect(
      screen.getByText("2 sessions: 10:00–10:30, 11:00–11:45"),
    ).toBeTruthy();
    expect(field(form.published).checked).toBe(true);
  });

  it("F-12 AC-008 an unknown id answers 404", async () => {
    await store();
    await expect(renderPage(false, "nope")).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("F-12 AC-008 says so when the dates can't be read", async () => {
    vi.spyOn(repositories.holidayDates, "list").mockResolvedValue({
      ok: false,
      error: { code: "unavailable" },
    } as never);
    await renderPage();
    expect(screen.getByRole("alert").textContent).toBe(
      texts.Holidays.unavailable,
    );
  });

  it("F-12 AC-011 says the date was added, once, right after adding", async () => {
    await store();
    const replace = vi.spyOn(window.history, "replaceState");
    await renderPage(true);
    expect(screen.getByRole("status").textContent).toBe(form.added);
    expect(replace).toHaveBeenCalledWith(null, "", window.location.pathname);
  });
});

describe("F-12 AC-013 a date with no held or booked session", () => {
  it("F-12 AC-013 has editable fields and windows, Remove on each, and warns when a window changes", async () => {
    await store();
    await renderPage();
    expect(field(form.date).readOnly).toBe(false);
    expect(screen.queryByText(form.lockedNote)).toBeNull();
    expect(screen.queryByText(form.dateLockedNote)).toBeNull();
    expect(screen.queryByText(form.windowWarning)).toBeNull();
    expect(removeButton(1)).toBeTruthy();
    expect(removeButton(2)).toBeTruthy();
    typeWindow(2, form.endTime, "12:00");
    expect(screen.getByText(form.windowWarning)).toBeTruthy();
    typeWindow(2, form.endTime, "11:45");
    expect(screen.queryByText(form.windowWarning)).toBeNull();
  });

  it("F-12 AC-013 saved with a changed window says Saved., rebuilds that session free and keeps the other's state", async () => {
    await store({ "10:00": "closed" });
    forwardToRoute();
    await renderPage();
    typeWindow(2, form.endTime, "12:00");
    await save();
    expect(screen.getByText(form.saved)).toBeTruthy();
    expect(slotTexts()).toEqual([
      "10:00 AM – 10:30 AMClosed",
      "11:00 AM – 12:00 PMFree",
    ]);
    const saved = await stored();
    expect(saved.slots.map((slot) => slot.endTime)).toEqual(["10:30", "12:00"]);
    expect(vi.mocked(revalidateTag)).toHaveBeenCalledWith(HOLIDAY_TAG, {
      expire: 0,
    });
  });

  it("F-12 AC-013 a changed window frees a closed session of that window again", async () => {
    await store({ "10:00": "closed" });
    forwardToRoute();
    await renderPage();
    typeWindow(1, form.endTime, "10:20");
    await save();
    expect(slotTexts()[0]).toBe("10:00 AM – 10:20 AMFree");
  });

  it("F-12 AC-013 saved with the windows unchanged keeps a closed session", async () => {
    await store({ "11:00": "closed" });
    forwardToRoute();
    await renderPage();
    type(form.deliveryDate, "2026-12-20");
    await save();
    expect((await stored()).deliveryDate).toBe("2026-12-20");
    expect(slotTexts()[1]).toBe("11:00 AM – 11:45 AMClosed");
  });

  it("F-12 AC-013 Remove drops a window and the save deletes its session", async () => {
    await store();
    forwardToRoute();
    await renderPage();
    fireEvent.click(removeButton(2));
    expect(screen.queryByRole("button", { name: /^Remove/ })).toBeNull();
    expect(screen.getByText(form.windowWarning)).toBeTruthy();
    await save();
    expect(slotTexts()).toEqual(["10:00 AM – 10:30 AMFree"]);
    expect((await stored()).slots).toHaveLength(1);
  });

  it("F-12 AC-013 Add a window and save adds a free session", async () => {
    await store();
    forwardToRoute();
    await renderPage();
    fireEvent.click(screen.getByRole("button", { name: form.addWindow }));
    typeWindow(3, form.startTime, "13:00");
    typeWindow(3, form.endTime, "13:30");
    await save();
    expect(slotTexts()).toEqual([
      "10:00 AM – 10:30 AMFree",
      "11:00 AM – 11:45 AMFree",
      "1:00 PM – 1:30 PMFree",
    ]);
  });

  it("F-12 AC-012 a window overlapping another is refused inside the window and nothing is saved", async () => {
    await store();
    forwardToRoute();
    await renderPage();
    typeWindow(2, form.startTime, "10:15");
    await save();
    const input = windowField(2, form.startTime);
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(
      (input.getAttribute("aria-describedby") ?? "")
        .split(" ")
        .map((id) => document.getElementById(id)?.textContent),
    ).toContain("This window overlaps window 1.");
    expect(document.activeElement).toBe(input);
    expect((await stored()).slots).toHaveLength(2);
    expect(revalidateTag).not.toHaveBeenCalled();
  });
});

describe("F-12 AC-013 a date with a held or booked session", () => {
  it("F-12 AC-013 shows the date and that window as read-only text with the lock notes, the other window editable and removable", async () => {
    await store({ "10:00": "held" });
    await renderPage();
    expect(screen.queryByLabelText(form.date)).toBeNull();
    expect(screen.getByText("2026-12-05")).toBeTruthy();
    expect(screen.getByText(form.dateLockedNote)).toBeTruthy();
    const locked = windowGroup(1);
    expect(locked.queryByLabelText(form.startTime)).toBeNull();
    expect(locked.queryByLabelText(form.endTime)).toBeNull();
    expect(locked.getByText("10:00")).toBeTruthy();
    expect(locked.getByText("10:30")).toBeTruthy();
    expect(locked.getByText(form.lockedNote)).toBeTruthy();
    expect(locked.queryByRole("button")).toBeNull();
    expect(windowField(2, form.startTime).readOnly).toBe(false);
    expect(windowGroup(2).queryByText(form.lockedNote)).toBeNull();
    expect(removeButton(2)).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Remove window 1" }),
    ).toBeNull();
    expect(screen.getByRole("button", { name: form.addWindow })).toBeTruthy();
    expect(field(form.deliveryDate).readOnly).toBe(false);
    expect(field(form.published).disabled).toBe(false);
  });

  it("F-12 AC-013 the other window can be changed and saved while the locked one keeps its state", async () => {
    await store({ "10:00": "booked" });
    forwardToRoute();
    await renderPage();
    typeWindow(2, form.endTime, "12:00");
    await save();
    expect(screen.getByText(form.saved)).toBeTruthy();
    expect(slotTexts()).toEqual([
      "10:00 AM – 10:30 AMBooked",
      "11:00 AM – 12:00 PMFree",
    ]);
  });

  it("F-12 AC-013 saves a changed delivery date", async () => {
    await store({ "10:00": "booked" });
    forwardToRoute();
    await renderPage();
    type(form.deliveryDate, "2026-12-22");
    await save();
    expect(screen.getByText(form.saved)).toBeTruthy();
    expect((await stored()).deliveryDate).toBe("2026-12-22");
  });

  it("F-12 AC-004 refuses to unpublish with its message, focus on Published, and saves nothing", async () => {
    await store({ "10:00": "held" });
    forwardToRoute();
    await renderPage();
    fireEvent.click(field(form.published));
    await save();
    expect(
      screen.getAllByRole("alert").map((alert) => alert.textContent),
    ).toContain("Unpublish is not possible while a session is held or booked.");
    expect(document.activeElement).toBe(field(form.published));
    expect((await stored()).published).toBe(true);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("F-12 AC-013 a draft with a held session can be saved as it is", async () => {
    await store({ "10:00": "held" }, false);
    forwardToRoute();
    await renderPage();
    fireEvent.click(field(form.published));
    await save();
    expect((await stored()).published).toBe(true);
  });
});

describe("F-12 AC-014 a failed save of a date", () => {
  it("F-12 AC-014 keeps the windows and the typed values and enables Save again", async () => {
    await store();
    fetchMock.mockResolvedValueOnce(
      Response.json({ error: "unavailable" }, { status: 503 }),
    );
    await renderPage();
    typeWindow(2, form.endTime, "12:00");
    await save();
    expect(screen.getByRole("alert").textContent).toBe(texts.Form.failed);
    expect(windowField(2, form.endTime).value).toBe("12:00");
    expect(
      (
        screen.getByRole("button", {
          name: texts.Form.save,
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
  });
});

describe("F-12 AC-015 leaving a date's form", () => {
  it("F-12 AC-015 asks before leaving with unsaved edits and not otherwise", async () => {
    await store();
    await renderPage();
    const back = screen.getByRole("link", { name: form.back });
    fireEvent.click(back);
    expect(screen.queryByText(texts.Unsaved.title)).toBeNull();
    type(form.deliveryDate, "2026-12-22");
    fireEvent.click(back);
    expect(screen.getByText(texts.Unsaved.title)).toBeTruthy();
  });

  it("F-12 AC-015 removing a window counts as an unsaved edit", async () => {
    await store();
    await renderPage();
    fireEvent.click(removeButton(1));
    fireEvent.click(screen.getByRole("link", { name: form.back }));
    expect(screen.getByText(texts.Unsaved.title)).toBeTruthy();
  });
});
