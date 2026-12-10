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
import * as slotsRoute from "../app/api/admin/holidays/[id]/slots/route";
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

function forwardToRoutes() {
  fetchMock.mockImplementation((url, init) => {
    const route = String(url).endsWith("/slots") ? slotsRoute : dateRoute;
    const handler = init?.method === "DELETE" ? dateRoute.DELETE : route.PUT;
    return handler(
      new Request(`https://wildcaninestudios.com${String(url)}`, {
        ...init,
        headers: {
          origin: "https://wildcaninestudios.com",
          "content-type": "application/json",
        },
      }),
      { params: Promise.resolve({ id: "hd-1" }) },
    );
  });
}

const button = (name: string) => screen.getByRole("button", { name });
const press = async (name: string) => {
  await act(async () => {
    fireEvent.click(button(name));
  });
};

async function stored() {
  const found = await repositories.holidayDates.get("hd-1");
  if (!found.ok || found.value === null) throw new Error("no date");
  return found.value;
}

const slots = texts.Holidays.slots;
const del = texts.Holidays.delete;

describe("F-12 AC-016 closing and reopening a slot", () => {
  it("F-12 AC-016 shows the header row, Close on free and Reopen on closed slots named with the time, none on held and booked", async () => {
    await store({ "10:00": "held", "11:00": "closed" });
    await renderPage();
    for (const column of [
      slots.columns.slot,
      slots.columns.state,
      slots.columns.action,
    ]) {
      expect(screen.getByText(column)).toBeTruthy();
    }
    expect(screen.getByText("Sessions")).toBeTruthy();
    expect(button("Reopen 11:00 AM").textContent).toBe(slots.reopen);
    expect(screen.queryByRole("button", { name: /10:00 AM/ })).toBeNull();
  });

  it("F-12 AC-016 names Close with the session's own start time and none on a booked session", async () => {
    await store({ "10:00": "booked" });
    await renderPage();
    expect(button("Close 11:00 AM").textContent).toBe(slots.close);
    expect(screen.queryByRole("button", { name: /10:00 AM/ })).toBeNull();
  });

  it("F-12 AC-016 Close saves the slot, says Slot closed. and keeps focus on the same slot's button, now Reopen", async () => {
    await store();
    forwardToRoutes();
    await renderPage();
    button("Close 11:00 AM").focus();
    await press("Close 11:00 AM");
    expect(screen.getByText(slots.closed)).toBeTruthy();
    const reopen = button("Reopen 11:00 AM");
    expect(document.activeElement).toBe(reopen);
    expect((await stored()).slots[1]?.status).toBe("closed");
    expect(vi.mocked(revalidateTag)).toHaveBeenCalledWith(HOLIDAY_TAG, {
      expire: 0,
    });
  });

  it("F-12 AC-016 Reopen frees a closed slot and says Slot reopened.", async () => {
    await store({ "11:00": "closed" });
    forwardToRoutes();
    await renderPage();
    await press("Reopen 11:00 AM");
    expect(screen.getByText(slots.reopened)).toBeTruthy();
    expect(button("Close 11:00 AM")).toBeTruthy();
    expect((await stored()).slots[1]?.status).toBe("free");
  });

  it("F-12 AC-016 the button is aria-disabled while saving", async () => {
    await store();
    let finish: (response: Response) => void = () => undefined;
    fetchMock.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    await renderPage();
    await press("Close 11:00 AM");
    expect(button("Close 11:00 AM").getAttribute("aria-disabled")).toBe("true");
    await act(async () => {
      fireEvent.click(button("Close 11:00 AM"));
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(async () => finish(Response.error()));
  });
});

describe("F-12 AC-017 a slot change that fails", () => {
  it("F-12 AC-017 leaves the slot as it was and says Couldn't save the slot.", async () => {
    await store();
    fetchMock.mockResolvedValue(new Response("{}", { status: 500 }));
    await renderPage();
    await press("Close 11:00 AM");
    expect(screen.getByText(slots.failed)).toBeTruthy();
    expect(screen.queryByText(slots.closed)).toBeNull();
    expect(button("Close 11:00 AM")).toBeTruthy();
    expect((await stored()).slots[1]?.status).toBe("free");
  });

  it("F-12 AC-017 a network failure is the same message", async () => {
    await store();
    fetchMock.mockRejectedValue(new TypeError("offline"));
    await renderPage();
    await press("Close 11:00 AM");
    expect(screen.getByText(slots.failed)).toBeTruthy();
  });
});

describe("F-12 AC-018 deleting a date", () => {
  it("F-12 AC-018 asks first, and Cancel keeps the date and returns focus to the button", async () => {
    await store();
    forwardToRoutes();
    await renderPage();
    button(del.button).focus();
    await act(async () => {
      fireEvent.click(button(del.button));
    });
    expect(screen.getByRole("alertdialog").textContent).toContain(del.text);
    expect(screen.getByRole("alertdialog").textContent).toContain(
      "Saturday, Dec 5, 2026 · 2 free sessions.",
    );
    await act(async () => {
      fireEvent.click(button(del.cancel));
    });
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(document.activeElement).toBe(button(del.button));
    expect(await repositories.holidayDates.get("hd-1")).toMatchObject({
      ok: true,
    });
    expect((await stored()).id).toBe("hd-1");
    expect(push).not.toHaveBeenCalled();
  });

  it("F-12 AC-018 Delete removes the date and opens the list that says it", async () => {
    await store();
    forwardToRoutes();
    await renderPage();
    await press(del.button);
    await press(del.confirm);
    expect(push).toHaveBeenCalledWith("/admin/holidays?deleted=1");
    const found = await repositories.holidayDates.get("hd-1");
    expect(found.ok && found.value).toBeNull();
    expect(vi.mocked(revalidateTag)).toHaveBeenCalledWith(HOLIDAY_TAG, {
      expire: 0,
    });
  });

  it("F-12 AC-018 a failed delete is said in the dialog and the date stays", async () => {
    await store();
    fetchMock.mockResolvedValue(new Response("{}", { status: 500 }));
    await renderPage();
    await press(del.button);
    await press(del.confirm);
    expect(screen.getByRole("alertdialog").textContent).toContain(del.failed);
    expect(push).not.toHaveBeenCalled();
  });

  it("F-12 AC-018 a date with a held or booked slot has no button and says why", async () => {
    await store({ "10:00": "held" });
    await renderPage();
    expect(screen.queryByRole("button", { name: del.button })).toBeNull();
    expect(screen.getByText(del.locked)).toBeTruthy();
  });

  it("F-12 AC-018 the list says Holiday date deleted. after a delete", async () => {
    const { default: HolidaysPage } =
      await import("../app/admin/(frame)/holidays/page");
    const page = await HolidaysPage({
      searchParams: Promise.resolve({ deleted: "1" }),
    });
    render(
      <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
        <UnsavedChangesProvider>{page as ReactNode}</UnsavedChangesProvider>
      </NextIntlClientProvider>,
    );
    expect(screen.getByRole("status").textContent).toBe(del.done);
  });
});
