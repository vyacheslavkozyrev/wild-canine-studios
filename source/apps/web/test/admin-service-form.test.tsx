import { LAUNCH_SERVICES } from "@wcs/core";
import { CATALOG_TAG, type Repositories } from "@wcs/server";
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
import ServicePage from "../app/admin/(frame)/services/[id]/page";
import * as serviceRoute from "../app/api/admin/services/[id]/route";
import { UnsavedChangesProvider } from "../components/admin/form/unsaved-changes";
import { SERVICES_URL } from "../components/admin/services/service-form";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";
import { activeServices, setContentRepositories } from "../site/content";
import {
  failingRead,
  setCatalogContent,
  setLaunchContent,
} from "./content-helpers";

// A service's form at `/admin/services/<id>` (F-11 screens 06 to 09).

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  unstable_cache: (read: () => Promise<unknown>) => read,
}));

const texts = adminMessages.Admin;
const form = texts.Services.form;
const fetchMock = vi.fn<typeof fetch>();
let repositories: Repositories;

beforeEach(async () => {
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
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  repositories = await setLaunchContent();
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const params = (id: string) => ({
  params: Promise.resolve({ id }),
  searchParams: Promise.resolve({}),
});

async function renderService(id: string) {
  const page: ReactNode = await ServicePage(params(id));
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      <UnsavedChangesProvider>{page}</UnsavedChangesProvider>
    </NextIntlClientProvider>,
  );
}

const field = (label: string) =>
  screen.getByLabelText(label) as HTMLInputElement;

const checkbox = () => field(form.active);

function type(label: string, value: string) {
  fireEvent.change(field(label), { target: { value } });
}

const LABELS = [
  form.nameEn,
  form.nameEs,
  form.descriptionEn,
  form.descriptionEs,
  form.sessionMinutes,
  form.photoCount,
  form.price,
];

const values = () => LABELS.map((label) => field(label).value);

async function submit() {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: texts.Form.save }));
  });
}

/** The fetch goes to the real admin route, as the browser's would. */
function forwardToRoute() {
  fetchMock.mockImplementation((url, init) => {
    const id = decodeURIComponent(String(url).slice(`${SERVICES_URL}/`.length));
    return serviceRoute.PUT(
      new Request(`https://wildcaninestudios.com${String(url)}`, {
        ...init,
        headers: {
          origin: "https://wildcaninestudios.com",
          "content-type": "application/json",
        },
      }),
      { params: Promise.resolve({ id }) },
    );
  });
}

async function storedServices() {
  const stored = await repositories.services.list();
  if (!stored.ok) throw new Error("no services");
  return stored.value;
}

async function storedService(id: string) {
  const service = (await storedServices()).find((entry) => entry.id === id);
  if (service === undefined) throw new Error(`no service "${id}"`);
  return service;
}

/** The texts an element's `aria-describedby` names. */
const description = (element: HTMLElement) =>
  (element.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent);

describe("F-11 AC-006 a service that can't be shown", () => {
  it.each(["unknown", "Gotcha-Day", "new-2"])(
    "F-11 AC-006 /admin/services/%s answers 404",
    async (id) => {
      await expect(ServicePage(params(id))).rejects.toMatchObject({
        digest: "NEXT_HTTP_ERROR_FALLBACK;404",
      });
    },
  );

  it.each([
    ["services", "service"],
    ["pricingSettings", "pricingSettings"],
  ] as const)(
    'F-11 AC-006 an unavailable %s read shows "Couldn\'t load the services." and no service data',
    async (repository, documentType) => {
      const launch = await setLaunchContent();
      setContentRepositories({
        ...launch,
        ...failingRead(repository, "unavailable"),
      });
      const logged = vi.spyOn(console, "error").mockReturnValue();
      await renderService("gotcha-day");
      expect(screen.getByRole("alert").textContent).toBe(
        texts.Services.unavailable,
      );
      expect(screen.queryByRole("textbox")).toBeNull();
      expect(document.body.textContent).not.toMatch(/Gotcha Day|\$/);
      expect(logged.mock.calls).toEqual([
        [`content read failed: ${documentType} unavailable`],
      ]);
    },
  );
});

describe("F-11 AC-007 the form of a service", () => {
  it("F-11 AC-007 is filled with the stored service, each field labelled with its language", async () => {
    await renderService("gotcha-day");
    expect(
      screen.getByRole("heading", { level: 1, name: "Gotcha Day" }),
    ).toBeTruthy();
    const crumb = screen.getByRole("navigation", {
      name: texts.Services.breadcrumb,
    });
    expect(crumb.textContent).toBe("Services›Gotcha Day");
    expect(
      screen.getByRole("link", { name: texts.Sections.services }),
    ).toBeTruthy();
    expect(values()).toEqual([
      "Gotcha Day",
      "Día de adopción",
      "45 minutes celebrating an adoption anniversary, 10 edited digital photos of your choice.",
      "45 minutos para celebrar un aniversario de adopción, 10 fotos digitales editadas a su elección.",
      "45",
      "10",
      "175.00",
    ]);
    expect(field(form.descriptionEn).tagName).toBe("TEXTAREA");
    expect(checkbox().type).toBe("checkbox");
    expect(checkbox().checked).toBe(true);
  });

  it("F-11 AC-007 gives the counts and the price their format hints and units", async () => {
    await renderService("gotcha-day");
    expect(description(field(form.sessionMinutes))).toEqual(["Whole number"]);
    expect(description(field(form.photoCount))).toEqual(["Whole number"]);
    expect(description(field(form.price))).toEqual(["At least $1.00"]);
    expect(screen.getByText(form.minutes)).toBeTruthy();
    expect(screen.getByText(form.currency)).toBeTruthy();
  });

  it.each([
    ["holiday-mini", "Holiday dates only"],
    ["gotcha-day", "Any date"],
  ])(
    "F-11 AC-007 %s shows its availability as text with its note, not as a field",
    async (id, availability) => {
      await renderService(id);
      expect(screen.getByText(availability)).toBeTruthy();
      expect(screen.getByText(form.availabilityNote)).toBeTruthy();
      expect(screen.queryByRole("radio")).toBeNull();
      expect(screen.queryByLabelText(form.availability)).toBeNull();
    },
  );

  it("F-11 AC-007 an inactive service has Active unticked", async () => {
    await setCatalogContent({
      services: LAUNCH_SERVICES.map((service) =>
        service.id === "gotcha-day" ? { ...service, active: false } : service,
      ),
    });
    await renderService("gotcha-day");
    expect(checkbox().checked).toBe(false);
  });
});

describe("F-11 AC-008 saving a service", () => {
  it('F-11 AC-008 sends the form to the route, saves it and shows "Saved…" with the saved values', async () => {
    forwardToRoute();
    const before = await storedService("gotcha-day");
    await renderService("gotcha-day");
    type(form.nameEn, "Gotcha Day party");
    type(form.sessionMinutes, "50");
    type(form.price, "185");
    await submit();
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(`${SERVICES_URL}/gotcha-day`);
    expect(init?.method).toBe("PUT");
    expect(JSON.parse(String(init?.body))).toEqual({
      name: { en: "Gotcha Day party", es: "Día de adopción" },
      description: before.description,
      sessionMinutes: 50,
      photoCount: 10,
      price: "185",
      availability: "any_date",
      active: true,
    });
    const after = await storedService("gotcha-day");
    expect(after).toEqual({
      ...before,
      name: { en: "Gotcha Day party", es: "Día de adopción" },
      sessionMinutes: 50,
      priceCents: 18500,
      updatedAt: after.updatedAt,
    });
    expect(vi.mocked(revalidateTag)).toHaveBeenCalledWith(CATALOG_TAG, {
      expire: 0,
    });
    expect(screen.getByRole("status").textContent).toBe(texts.Form.saved);
    expect(values().slice(4)).toEqual(["50", "10", "185.00"]);
    expect(field(form.nameEn).value).toBe("Gotcha Day party");
    expect(
      screen.getByRole("heading", { level: 1, name: "Gotcha Day party" }),
    ).toBeTruthy();
  });

  it("F-11 AC-008 the public pages read the new values, and an inactive service is not shown on them", async () => {
    forwardToRoute();
    await renderService("gotcha-day");
    type(form.photoCount, "12");
    type(form.price, "190.00");
    await submit();
    const changed = (await activeServices()).find(
      (service) => service.id === "gotcha-day",
    );
    expect(changed).toMatchObject({ photoCount: 12, priceCents: 19000 });
    fireEvent.click(checkbox());
    await submit();
    expect(screen.getByRole("status").textContent).toBe(texts.Form.saved);
    expect(checkbox().checked).toBe(false);
    expect((await activeServices()).map((service) => service.id)).toEqual([
      "holiday-mini",
      "standard",
    ]);
  });

  it('F-11 AC-008 "Saved…" goes once a value is changed again', async () => {
    forwardToRoute();
    await renderService("gotcha-day");
    type(form.price, "180.00");
    await submit();
    expect(screen.getByRole("status").textContent).toBe(texts.Form.saved);
    fireEvent.click(checkbox());
    expect(screen.queryByRole("status")).toBeNull();
  });
});

describe("F-11 AC-009 a refused value", () => {
  it.each([
    [form.nameEn, "", form.missing.nameEn],
    [form.nameEs, "  ", form.missing.nameEs],
    [form.descriptionEn, "", form.missing.descriptionEn],
    [form.descriptionEs, "", form.missing.descriptionEs],
    [form.sessionMinutes, "0", texts.Errors.invalid_count],
    [form.sessionMinutes, "1.5", texts.Errors.invalid_count],
    [form.sessionMinutes, "", texts.Errors.invalid_count],
    [form.photoCount, "-3", texts.Errors.invalid_count],
    [form.photoCount, "ten", texts.Errors.invalid_count],
    [form.price, "", texts.Errors.invalid_amount],
    [form.price, "175.005", texts.Errors.invalid_amount],
    [form.price, "$175", texts.Errors.invalid_amount],
    [form.price, "0.99", texts.Errors.below_minimum],
    [
      form.price,
      "15.00",
      "After the 10% referral discount, the price must still cover the $20.00 deposit.",
    ],
  ])(
    'F-11 AC-009 %s "%s" is shown by its field, gets focus and saves nothing',
    async (label, typed, message) => {
      forwardToRoute();
      const before = await storedServices();
      await renderService("standard");
      type(label, typed);
      await submit();
      const input = field(label);
      expect(input.getAttribute("aria-invalid")).toBe("true");
      expect(description(input)).toContain(message);
      expect(document.activeElement).toBe(input);
      expect(screen.getByRole("alert").textContent).toBe(
        `Please fix 1 field: ${label}.`,
      );
      expect(input.value).toBe(typed);
      expect(await storedServices()).toEqual(before);
      expect(revalidateTag).not.toHaveBeenCalled();
      expect(screen.queryByText(texts.Form.saved)).toBeNull();
    },
  );

  it.each([
    [form.nameEs, "", form.missing.nameEs],
    [form.photoCount, "0", texts.Errors.invalid_count],
  ])(
    "F-11 AC-009 with %s wrong above a wrong price, focus goes to the first wrong field",
    async (label, typed, message) => {
      forwardToRoute();
      await renderService("standard");
      type(label, typed);
      type(form.price, "abc");
      await submit();
      const input = field(label);
      expect(document.activeElement).toBe(input);
      expect(description(input)).toContain(message);
      expect(field(form.price).getAttribute("aria-invalid")).toBeNull();
    },
  );

  it("F-11 AC-009 the other typed values stay in the form", async () => {
    forwardToRoute();
    await renderService("standard");
    type(form.nameEs, "");
    type(form.photoCount, "16");
    fireEvent.click(checkbox());
    await submit();
    expect(values()).toEqual([
      "Standard",
      "",
      "60 minutes, 15 edited digital photos of your choice.",
      "60 minutos, 15 fotos digitales editadas a su elección.",
      "60",
      "16",
      "200.00",
    ]);
    expect(checkbox().checked).toBe(false);
  });
});

describe("F-11 AC-010 the last active service", () => {
  it('F-11 AC-010 unticking Active on the only active service is refused with "At least one service must stay active."', async () => {
    forwardToRoute();
    for (const id of ["holiday-mini", "gotcha-day"]) {
      await repositories.services.put({
        ...(await storedService(id)),
        active: false,
      });
    }
    await renderService("standard");
    fireEvent.click(checkbox());
    await submit();
    const active = checkbox();
    expect(active.getAttribute("aria-invalid")).toBe("true");
    expect(description(active)).toEqual([form.lastActive]);
    expect(document.activeElement).toBe(active);
    expect(active.checked).toBe(false);
    expect(screen.getByRole("alert").textContent).toBe(
      "Please fix 1 field: Active.",
    );
    expect(revalidateTag).not.toHaveBeenCalled();
    expect((await storedService("standard")).active).toBe(true);
  });
});

describe("F-11 AC-011 failures and the saving state", () => {
  it.each([
    ["unavailable", 503],
    ["not_found", 404],
  ])(
    'F-11 AC-011 a %s answer shows "Couldn\'t save…" above the button and keeps the typed values',
    async (error, status) => {
      fetchMock.mockResolvedValueOnce(Response.json({ error }, { status }));
      await renderService("gotcha-day");
      type(form.price, "190.00");
      await submit();
      const alert = screen.getByRole("alert");
      expect(alert.textContent).toBe(texts.Form.failed);
      expect(
        alert.compareDocumentPosition(
          screen.getByRole("button", { name: texts.Form.save }),
        ) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(field(form.price).value).toBe("190.00");
      expect(screen.queryByText(texts.Form.saved)).toBeNull();
    },
  );

  it("F-11 AC-011 missing pricing settings refuse the save through the route and nothing is saved", async () => {
    forwardToRoute();
    const before = await storedServices();
    await renderService("gotcha-day");
    setContentRepositories({
      ...repositories,
      pricingSettings: {
        ...repositories.pricingSettings,
        get: () => Promise.resolve({ ok: true as const, value: null }),
      },
    });
    type(form.price, "190.00");
    await submit();
    expect(screen.getByRole("alert").textContent).toBe(texts.Form.failed);
    expect(await storedServices()).toEqual(before);
  });

  it('F-11 AC-011 while saving the button is disabled and says "Saving…"', async () => {
    let finish: (response: Response) => void = () => undefined;
    fetchMock.mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        finish = resolve;
      }),
    );
    await renderService("gotcha-day");
    type(form.price, "190.00");
    fireEvent.click(screen.getByRole("button", { name: texts.Form.save }));
    const saving = screen.getByRole("button", { name: texts.Form.saving });
    expect((saving as HTMLButtonElement).disabled).toBe(true);
    await act(async () => {
      finish(Response.json({ error: "unavailable" }, { status: 503 }));
    });
    expect(
      (
        screen.getByRole("button", {
          name: texts.Form.save,
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
  });
});

describe("F-11 AC-025 leaving the service form", () => {
  it('F-11 AC-025 "← Services" and the breadcrumb ask only while edits are unsaved', async () => {
    await renderService("gotcha-day");
    const back = screen.getByRole("link", { name: form.back });
    expect(back.getAttribute("href")).toBe("/admin/services");
    fireEvent.click(back);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    type(form.nameEs, "Día de adopción feliz");
    fireEvent.click(back);
    expect(screen.getByRole("alertdialog").textContent).toContain(
      texts.Unsaved.title,
    );
    fireEvent.click(screen.getByRole("button", { name: texts.Unsaved.stay }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(field(form.nameEs).value).toBe("Día de adopción feliz");
    fireEvent.click(
      screen.getByRole("link", { name: texts.Sections.services }),
    );
    expect(screen.getByRole("alertdialog")).toBeTruthy();
  });

  it("F-11 AC-025 an unticked Active counts as an unsaved edit", async () => {
    await renderService("gotcha-day");
    fireEvent.click(checkbox());
    fireEvent.click(screen.getByRole("link", { name: form.back }));
    expect(screen.getByRole("alertdialog")).toBeTruthy();
  });

  it("F-11 AC-025 closing or reloading the tab triggers the browser's prompt only while edits are unsaved", async () => {
    forwardToRoute();
    const unload = () => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    await renderService("gotcha-day");
    expect(unload()).toBe(false);
    type(form.price, "190.00");
    expect(unload()).toBe(true);
    await submit();
    expect(unload()).toBe(false);
  });
});
