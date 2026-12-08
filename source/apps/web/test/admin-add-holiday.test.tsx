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

const LAUNCH = {
  [form.date]: "2026-12-05",
  [form.deliveryDate]: "2026-12-19",
  [form.startTime]: "10:00",
  [form.endTime]: "14:00",
};

function typeLaunch(overrides: Record<string, string> = {}) {
  for (const [label, value] of Object.entries({ ...LAUNCH, ...overrides })) {
    type(label, value);
  }
}

const values = () =>
  [form.date, form.deliveryDate, form.startTime, form.endTime].map(
    (label) => field(label).value,
  );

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
  it("F-12 AC-010 shows labelled empty fields, the slot length as text and Published unticked", async () => {
    await renderNew();
    expect(
      screen.getByRole("heading", { level: 1, name: texts.Holidays.addTitle }),
    ).toBeTruthy();
    expect(
      screen.getByRole("navigation", { name: texts.Holidays.breadcrumb })
        .textContent,
    ).toBe(`${texts.Sections.holidays}›${texts.Holidays.new}`);
    expect(values()).toEqual(["", "", "", ""]);
    expect(field(form.published).type).toBe("checkbox");
    expect(field(form.published).checked).toBe(false);
    expect(screen.getByText("20 minutes per slot")).toBeTruthy();
    expect(screen.queryByLabelText(form.slotLength)).toBeNull();
    expect(screen.getByText(form.slotLengthNote)).toBeTruthy();
    expect(description(field(form.date))).toEqual([form.dateHint]);
    expect(description(field(form.startTime))).toEqual([form.timeHint]);
    expect(screen.getByRole("button", { name: form.create })).toBeTruthy();
  });

  it("F-12 AC-010 shows no preview until the typed times are valid, then the slot count computed from them", async () => {
    await renderNew();
    expect(screen.queryByText(/slots?,/)).toBeNull();
    type(form.startTime, "10:00");
    expect(screen.queryByText(/slots?,/)).toBeNull();
    type(form.endTime, "14:00");
    expect(screen.getByText("12 slots, 10:00 to 13:40")).toBeTruthy();
    type(form.endTime, "10:20");
    expect(screen.getByText("1 slot, 10:00 to 10:00")).toBeTruthy();
    type(form.endTime, "10:10");
    expect(screen.queryByText(/slots?,/)).toBeNull();
    type(form.endTime, "09:00");
    expect(screen.queryByText(/slots?,/)).toBeNull();
    type(form.endTime, "25:00");
    expect(screen.queryByText(/slots?,/)).toBeNull();
  });
});

describe("F-12 AC-011 adding a holiday date", () => {
  it("F-12 AC-011 posts the form, stores the date with its 12 free slots and opens its page", async () => {
    forwardToRoute();
    await renderNew();
    typeLaunch();
    await submit();
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(HOLIDAYS_URL);
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({
      date: "2026-12-05",
      deliveryDate: "2026-12-19",
      startTime: "10:00",
      endTime: "14:00",
      published: false,
    });
    const stored = await storedDates();
    expect(stored).toHaveLength(1);
    const [saved] = stored;
    expect(saved?.slots).toHaveLength(12);
    expect(saved?.slots.every((slot) => slot.status === "free")).toBe(true);
    expect(saved?.slots[0]?.startTime).toBe("10:00");
    expect(saved?.slots[11]?.startTime).toBe("13:40");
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
    expect(values()).toEqual(["2026-12-05", "2026-12-19", "10:00", "14:00"]);
    expect(await storedDates()).toHaveLength(1);
    expect(push).not.toHaveBeenCalled();
  });

  it.each([
    [form.date, "", errors.date],
    [form.date, "2026-02-30", errors.date],
    [form.deliveryDate, "", errors.deliveryDate],
    [form.deliveryDate, "2026-12-04", errors.deliveryBeforeDate],
    [form.startTime, "", errors.time],
    [form.startTime, "25:00", errors.time],
    [form.endTime, "", errors.time],
    [form.endTime, "10:00", errors.endBeforeStart],
    [form.endTime, "10:10", errors.rangeTooShort.replace("{minutes}", "20")],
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

  it("F-12 AC-012 focus goes to the field core refuses first", async () => {
    forwardToRoute();
    await renderNew();
    typeLaunch({ [form.deliveryDate]: "2026-12-01", [form.endTime]: "09:30" });
    await submit();
    expect(document.activeElement).toBe(field(form.endTime));
    expect(description(field(form.endTime))).toContain(errors.endBeforeStart);
    expect(values()).toEqual(["2026-12-05", "2026-12-01", "10:00", "09:30"]);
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
    expect(values()).toEqual(["2026-12-05", "2026-12-19", "10:00", "14:00"]);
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
    type(form.date, "2026-12-05");
    fireEvent.click(back);
    expect(screen.getByRole("alertdialog").textContent).toContain(
      texts.Unsaved.title,
    );
    fireEvent.click(screen.getByRole("button", { name: texts.Unsaved.stay }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(field(form.date).value).toBe("2026-12-05");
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
