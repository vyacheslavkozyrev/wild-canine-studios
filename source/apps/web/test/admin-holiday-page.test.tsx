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
import { twentyMinuteWindows } from "./content-helpers";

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

async function store(
  statuses: Record<string, "held" | "booked" | "closed"> = {},
  published = true,
): Promise<HolidayDateDocument> {
  const built = buildHolidayDate({
    id: "hd-1",
    date: "2026-12-05",
    deliveryDate: "2026-12-19",
    windows: twentyMinuteWindows("10:00", "14:00"),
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

describe("F-12 AC-008 the slots of a date", () => {
  it("F-12 AC-008 shows the date, the form filled and the slots in time order with their state as text", async () => {
    await store({ "10:40": "closed", "11:00": "held", "11:20": "booked" });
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
    const items = slotTexts();
    expect(items).toHaveLength(12);
    expect(items[0]).toBe("10:00 AM – 10:20 AMFree");
    expect(items[2]).toBe("10:40 AM – 11:00 AMClosed");
    expect(items[3]).toBe("11:00 AM – 11:20 AMHeld");
    expect(items[4]).toBe("11:20 AM – 11:40 AMBooked");
    expect(items[11]).toBe("1:40 PM – 2:00 PMFree");
  });

  it("F-12 AC-008 fills the form with the stored date", async () => {
    await store({ "10:40": "closed" });
    await renderPage();
    expect(field(form.date).value).toBe("2026-12-05");
    expect(field(form.deliveryDate).value).toBe("2026-12-19");
    expect(field(form.startTime).value).toBe("10:00");
    expect(field(form.endTime).value).toBe("14:00");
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

describe("F-12 AC-013 a date with no held or booked slot", () => {
  it("F-12 AC-013 has editable fields and warns when the times change", async () => {
    await store();
    await renderPage();
    expect(field(form.date).readOnly).toBe(false);
    expect(screen.queryByText(form.lockedNote)).toBeNull();
    expect(screen.queryByText(form.timesWarning)).toBeNull();
    type(form.endTime, "13:00");
    expect(screen.getByText(form.timesWarning)).toBeTruthy();
    type(form.endTime, "14:00");
    expect(screen.queryByText(form.timesWarning)).toBeNull();
  });

  it("F-12 AC-013 saved with changed times says Saved. and shows rebuilt free slots", async () => {
    await store({ "10:20": "closed" });
    forwardToRoute();
    await renderPage();
    type(form.endTime, "13:00");
    await save();
    expect(screen.getByText(form.saved)).toBeTruthy();
    expect(slotTexts()).toEqual(["10:00 AM – 1:00 PMFree"]);
    expect(slotTexts().every((text) => text.endsWith("Free"))).toBe(true);
    const saved = await stored();
    expect(saved.slots.at(-1)?.endTime).toBe("13:00");
    expect(saved.slots.every((slot) => slot.status === "free")).toBe(true);
    expect(vi.mocked(revalidateTag)).toHaveBeenCalledWith(HOLIDAY_TAG, {
      expire: 0,
    });
  });

  it("F-12 AC-013 saved with the same times keeps a closed slot", async () => {
    await store({ "10:20": "closed" });
    forwardToRoute();
    await renderPage();
    type(form.deliveryDate, "2026-12-20");
    await save();
    expect((await stored()).deliveryDate).toBe("2026-12-20");
    expect(slotTexts()[1]).toBe("10:20 AM – 10:40 AMClosed");
  });
});

describe("F-12 AC-013 a date with a held or booked slot", () => {
  it("F-12 AC-013 shows date and times as read-only text with the lock note, the delivery date and Published editable", async () => {
    await store({ "10:20": "held" });
    await renderPage();
    expect(screen.queryByLabelText(form.date)).toBeNull();
    expect(screen.queryByLabelText(form.startTime)).toBeNull();
    expect(screen.queryByLabelText(form.endTime)).toBeNull();
    expect(screen.getByText("2026-12-05")).toBeTruthy();
    expect(screen.getByText("10:00")).toBeTruthy();
    expect(screen.getByText("14:00")).toBeTruthy();
    expect(screen.getByText(form.lockedNote)).toBeTruthy();
    expect(field(form.deliveryDate).readOnly).toBe(false);
    expect(field(form.published).disabled).toBe(false);
  });

  it("F-12 AC-013 saves a changed delivery date", async () => {
    await store({ "10:20": "booked" });
    forwardToRoute();
    await renderPage();
    type(form.deliveryDate, "2026-12-22");
    await save();
    expect(screen.getByText(form.saved)).toBeTruthy();
    expect((await stored()).deliveryDate).toBe("2026-12-22");
  });

  it("F-12 AC-004 refuses to unpublish with its message, focus on Published, and saves nothing", async () => {
    await store({ "10:20": "held" });
    forwardToRoute();
    await renderPage();
    fireEvent.click(field(form.published));
    await save();
    expect(
      screen.getAllByRole("alert").map((alert) => alert.textContent),
    ).toContain(form.errors.unpublishLocked);
    expect(document.activeElement).toBe(field(form.published));
    expect((await stored()).published).toBe(true);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("F-12 AC-013 a draft with a held slot can be saved as it is", async () => {
    await store({ "10:20": "held" }, false);
    forwardToRoute();
    await renderPage();
    fireEvent.click(field(form.published));
    await save();
    expect((await stored()).published).toBe(true);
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
});
