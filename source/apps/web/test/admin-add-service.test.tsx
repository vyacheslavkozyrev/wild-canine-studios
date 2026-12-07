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
import NewServicePage from "../app/admin/(frame)/services/new/page";
import ServicePage from "../app/admin/(frame)/services/[id]/page";
import * as servicesRoute from "../app/api/admin/services/route";
import { UnsavedChangesProvider } from "../components/admin/form/unsaved-changes";
import { SERVICES_URL } from "../components/admin/services/service-form";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";
import { activeServices, setContentRepositories } from "../site/content";
import { failingRead, setLaunchContent } from "./content-helpers";

// Adding a service at `/admin/services/new` (F-11 screens 10 to 12).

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
  push.mockReset();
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

function show(page: ReactNode) {
  render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      <UnsavedChangesProvider>{page}</UnsavedChangesProvider>
    </NextIntlClientProvider>,
  );
}

async function renderNew() {
  show(await NewServicePage());
}

async function renderService(id: string, query: Record<string, string>) {
  show(
    await ServicePage({
      params: Promise.resolve({ id }),
      searchParams: Promise.resolve(query),
    }),
  );
}

const field = (label: string) =>
  screen.getByLabelText(label) as HTMLInputElement;

const radio = (name: string) =>
  screen.getByRole("radio", { name }) as HTMLInputElement;

const choices = form.availabilityChoice;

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

const PUPPY = [
  "Puppy portrait",
  "Retrato de cachorro",
  "A calm 30 minutes for a new puppy, 8 edited digital photos of your choice.",
  "Unos tranquilos 30 minutos para un cachorro nuevo, 8 fotos digitales editadas a su elección.",
  "30",
  "8",
  "150.00",
];

function typePuppy() {
  LABELS.forEach((label, index) => type(label, PUPPY[index] ?? ""));
}

async function submit() {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: form.create }));
  });
}

/** The fetch goes to the real admin route, as the browser's would. */
function forwardToRoute() {
  fetchMock.mockImplementation((url, init) =>
    servicesRoute.POST(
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

async function storedServices() {
  const stored = await repositories.services.list();
  if (!stored.ok) throw new Error("no services");
  return stored.value;
}

/** The texts an element's `aria-describedby` names. */
const description = (element: HTMLElement) =>
  (element.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent);

describe("F-11 AC-012 the add form", () => {
  it("F-11 AC-012 shows the service form empty, with Active ticked, under its title", async () => {
    await renderNew();
    expect(
      screen.getByRole("heading", { level: 1, name: texts.Services.add }),
    ).toBeTruthy();
    expect(
      screen.getByRole("navigation", { name: texts.Services.breadcrumb })
        .textContent,
    ).toBe(`Services›${texts.Services.add}`);
    expect(values()).toEqual(["", "", "", "", "", "", ""]);
    expect(field(form.descriptionEn).tagName).toBe("TEXTAREA");
    expect(field(form.active).checked).toBe(true);
    expect(description(field(form.price))).toEqual([form.amountHint]);
    expect(screen.getByRole("button", { name: form.create })).toBeTruthy();
  });

  it("F-11 AC-012 offers the availability with each option explained, nothing preselected, and the note below", async () => {
    await renderNew();
    const group = screen.getByRole("radiogroup", { name: form.availability });
    expect(
      screen.getAllByRole("radio").map((option) => option.closest("label")),
    ).toHaveLength(2);
    expect(radio(choices.holiday).checked).toBe(false);
    expect(radio(choices.any_date).checked).toBe(false);
    expect(description(group)).toEqual([form.availabilityNote]);
    const note = screen.getByText(form.availabilityNote);
    expect(
      radio(choices.any_date).compareDocumentPosition(note) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("F-11 AC-012 shows the services error when the pricing settings can't be read", async () => {
    setContentRepositories({
      ...repositories,
      ...failingRead("pricingSettings", "unavailable"),
    });
    vi.spyOn(console, "error").mockReturnValue();
    await renderNew();
    expect(screen.getByRole("alert").textContent).toBe(
      texts.Services.unavailable,
    );
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});

describe("F-11 AC-013 adding a service", () => {
  it("F-11 AC-013 posts the form, stores the service last with an id from its English name and opens its page", async () => {
    forwardToRoute();
    await renderNew();
    typePuppy();
    fireEvent.click(radio(choices.any_date));
    await submit();
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(SERVICES_URL);
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({
      name: { en: "Puppy portrait", es: "Retrato de cachorro" },
      description: { en: PUPPY[2], es: PUPPY[3] },
      sessionMinutes: 30,
      photoCount: 8,
      price: "150.00",
      availability: "any_date",
      active: true,
    });
    const stored = await storedServices();
    expect(stored.map((service) => service.id)).toEqual([
      "holiday-mini",
      "gotcha-day",
      "standard",
      "puppy-portrait",
    ]);
    expect(stored.at(-1)).toMatchObject({
      sortOrder: 4,
      priceCents: 15000,
      availability: "any_date",
      active: true,
    });
    expect(vi.mocked(revalidateTag)).toHaveBeenCalledWith(CATALOG_TAG, {
      expire: 0,
    });
    expect((await activeServices()).map((service) => service.id)).toContain(
      "puppy-portrait",
    );
    expect(push).toHaveBeenCalledWith("/admin/services/puppy-portrait?added=1");
  });

  it("F-11 AC-013 a second click after the service was added posts nothing", async () => {
    forwardToRoute();
    await renderNew();
    typePuppy();
    fireEvent.click(radio(choices.any_date));
    await submit();
    await submit();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect((await storedServices()).map((service) => service.id)).toEqual([
      "holiday-mini",
      "gotcha-day",
      "standard",
      "puppy-portrait",
    ]);
  });

  it("F-11 AC-013 a taken id gets -2", async () => {
    forwardToRoute();
    await renderNew();
    typePuppy();
    type(form.nameEn, "Standard");
    fireEvent.click(radio(choices.holiday));
    await submit();
    expect(push).toHaveBeenCalledWith("/admin/services/standard-2?added=1");
    expect((await storedServices()).at(-1)).toMatchObject({
      id: "standard-2",
      availability: "holiday",
    });
  });

  it('F-11 AC-013 the new service\'s page says "Service added…" with its availability as text, once', async () => {
    forwardToRoute();
    await renderNew();
    typePuppy();
    fireEvent.click(radio(choices.any_date));
    await submit();
    cleanup();
    window.history.pushState(
      null,
      "",
      "/admin/services/puppy-portrait?added=1",
    );
    await renderService("puppy-portrait", { added: "1" });
    expect(screen.getByRole("status").textContent).toBe(form.added);
    expect(
      screen.getByRole("heading", { level: 1, name: "Puppy portrait" }),
    ).toBeTruthy();
    expect(values()).toEqual(PUPPY);
    expect(screen.getByText(texts.Services.availability.any_date)).toBeTruthy();
    expect(screen.queryByRole("radio")).toBeNull();
    expect(window.location.search).toBe("");
    type(form.price, "155.00");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("F-11 AC-013 a service's page without the query says nothing about adding", async () => {
    await renderService("standard", {});
    expect(screen.queryByText(form.added)).toBeNull();
  });
});

describe("F-11 AC-014 a refused new service", () => {
  it('F-11 AC-014 a missing availability shows "Choose when this service can be booked.", focuses the first option and saves nothing', async () => {
    forwardToRoute();
    const before = await storedServices();
    await renderNew();
    typePuppy();
    await submit();
    const first = radio(choices.holiday);
    const group = screen.getByRole("radiogroup", { name: form.availability });
    expect(group.getAttribute("aria-invalid")).toBe("true");
    expect(description(first)).toEqual([form.availabilityMissing]);
    expect(description(radio(choices.any_date))).toEqual([
      form.availabilityMissing,
    ]);
    expect(document.activeElement).toBe(first);
    expect(screen.getByRole("alert").textContent).toBe(
      `Please fix 1 field: ${form.availability}.`,
    );
    expect(values()).toEqual(PUPPY);
    expect(field(form.active).checked).toBe(true);
    expect(await storedServices()).toEqual(before);
    expect(revalidateTag).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it.each([
    [form.nameEs, "", form.missing.nameEs],
    [form.descriptionEn, "", form.missing.descriptionEn],
    [form.sessionMinutes, "1.5", texts.Errors.invalid_count],
    [form.photoCount, "0", texts.Errors.invalid_count],
    [form.price, "", texts.Errors.invalid_amount],
    [form.price, "0.99", texts.Errors.below_minimum],
    [
      form.price,
      "15.00",
      "After the 10% referral discount, the price must still cover the $20.00 deposit.",
    ],
  ])(
    'F-11 AC-014 the checks of AC-009 apply: %s "%s" is refused by its field and nothing is saved',
    async (label, typed, message) => {
      forwardToRoute();
      const before = await storedServices();
      await renderNew();
      typePuppy();
      fireEvent.click(radio(choices.any_date));
      type(label, typed);
      await submit();
      const input = field(label);
      expect(input.getAttribute("aria-invalid")).toBe("true");
      expect(description(input)).toContain(message);
      expect(document.activeElement).toBe(input);
      expect(input.value).toBe(typed);
      expect(radio(choices.any_date).checked).toBe(true);
      expect(await storedServices()).toEqual(before);
      expect(push).not.toHaveBeenCalled();
    },
  );

  it("F-11 AC-014 a refused add uses up no id", async () => {
    forwardToRoute();
    await renderNew();
    typePuppy();
    await submit();
    fireEvent.click(radio(choices.any_date));
    await submit();
    expect(push).toHaveBeenCalledWith("/admin/services/puppy-portrait?added=1");
  });

  it('F-11 AC-014 a failed save shows "Couldn\'t save…" and keeps the typed values', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({ error: "unavailable" }, { status: 503 }),
    );
    await renderNew();
    typePuppy();
    fireEvent.click(radio(choices.holiday));
    await submit();
    expect(screen.getByRole("alert").textContent).toBe(texts.Form.failed);
    expect(values()).toEqual(PUPPY);
    expect(radio(choices.holiday).checked).toBe(true);
    expect(push).not.toHaveBeenCalled();
  });
});

describe("F-11 AC-025 leaving the add form", () => {
  it('F-11 AC-025 "← Services" asks only once something is typed or chosen', async () => {
    await renderNew();
    const back = screen.getByRole("link", { name: form.back });
    expect(back.getAttribute("href")).toBe("/admin/services");
    fireEvent.click(back);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    fireEvent.click(radio(choices.holiday));
    fireEvent.click(back);
    expect(screen.getByRole("alertdialog").textContent).toContain(
      texts.Unsaved.title,
    );
    fireEvent.click(screen.getByRole("button", { name: texts.Unsaved.stay }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(radio(choices.holiday).checked).toBe(true);
  });

  it("F-11 AC-025 a typed name asks before the breadcrumb leaves", async () => {
    await renderNew();
    type(form.nameEn, "Puppy portrait");
    fireEvent.click(
      screen.getByRole("link", { name: texts.Sections.services }),
    );
    expect(screen.getByRole("alertdialog")).toBeTruthy();
  });

  it("F-11 AC-025 closing or reloading the tab triggers the browser's prompt only while edits are unsaved", async () => {
    forwardToRoute();
    const unload = () => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    await renderNew();
    expect(unload()).toBe(false);
    typePuppy();
    fireEvent.click(radio(choices.any_date));
    expect(unload()).toBe(true);
    await submit();
    expect(push).toHaveBeenCalled();
    expect(unload()).toBe(false);
  });
});
