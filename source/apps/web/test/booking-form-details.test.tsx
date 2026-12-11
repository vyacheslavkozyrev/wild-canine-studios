import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BookingForm } from "../components/book/booking-form";
import type { FormData } from "../components/book/form-types";
import { messageAt, renderInLocale } from "./intl-helpers";
import { formTexts } from "./release-fixtures";

vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh: () => undefined }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const data: FormData = {
  services: [
    {
      id: "standard",
      name: { en: "Standard", es: "Estándar" },
      priceCents: 20000,
      kind: "any_date",
    },
  ],
  holidaySlots: [],
  discountPercent: 15,
  serviceArea: {
    en: "Sessions take place near Buffalo Grove.",
    es: "Las sesiones son cerca de Buffalo Grove.",
  },
  texts: formTexts,
};

const text = (locale: string, key: string) =>
  String(messageAt(locale, `Booking.${key}`));

function renderForm(locale = "en") {
  return renderInLocale(
    locale,
    <BookingForm data={data} initialServiceId="standard" />,
  );
}

function stubReferral(body: unknown, ok = true) {
  const fetchMock = vi.fn(() =>
    Promise.resolve({ ok, json: () => Promise.resolve(body) }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("F-14 booking form, details", () => {
  it("F-14 AC-011 shows the service-area statement with the location, in the page language", () => {
    renderForm("es");
    const location = screen.getByLabelText(
      new RegExp(text("es", "locationLabel")),
    );
    expect((location as HTMLInputElement).required).toBe(true);
    expect(location.getAttribute("aria-describedby")).toContain(
      "location-area",
    );
    expect(screen.getAllByText(data.serviceArea.es).length).toBeGreaterThan(0);
    expect(screen.getByText(text("es", "locationHint"))).toBeTruthy();
  });

  it("F-14 AC-012 asks for the name, email and phone with the right type, autocomplete and keyboard", () => {
    renderForm();
    const name = screen.getByLabelText(/Full name/);
    const email = screen.getByLabelText(/^Email/);
    const phone = screen.getByLabelText(/^Phone/);
    expect(name).toHaveProperty("type", "text");
    expect(name.getAttribute("autocomplete")).toBe("name");
    expect(email).toHaveProperty("type", "email");
    expect(email.getAttribute("autocomplete")).toBe("email");
    expect(email.getAttribute("inputmode")).toBe("email");
    expect(phone).toHaveProperty("type", "tel");
    expect(phone.getAttribute("autocomplete")).toBe("tel");
    expect(phone.getAttribute("inputmode")).toBe("tel");
    for (const field of [name, email, phone])
      expect((field as HTMLInputElement).required).toBe(true);
  });

  it("F-14 AC-013 takes one to five pets, and the last cannot be removed", () => {
    renderForm();
    expect(screen.queryByRole("button", { name: /Remove pet/ })).toBeNull();
    for (let i = 0; i < 4; i += 1) {
      fireEvent.click(screen.getByRole("button", { name: /Add another pet/ }));
    }
    expect(screen.getAllByLabelText(/^Breed/)).toHaveLength(5);
    expect(
      screen.queryByRole("button", { name: /Add another pet/ }),
    ).toBeNull();
    fireEvent.change(screen.getAllByLabelText(/^Name/)[2] as HTMLElement, {
      target: { value: "Pip" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Remove pet 1" }));
    expect(screen.getAllByLabelText(/^Breed/)).toHaveLength(4);
    expect(screen.getByDisplayValue("Pip")).toBeTruthy();
    for (let i = 0; i < 3; i += 1) {
      fireEvent.click(
        screen.getAllByRole("button", { name: /Remove pet/ })[0] as HTMLElement,
      );
    }
    expect(screen.getAllByLabelText(/^Breed/)).toHaveLength(1);
    expect(screen.queryByRole("button", { name: /Remove pet/ })).toBeNull();
  });

  it("F-14 AC-014 keeps the concerns and notes, with the prints hint, optional", () => {
    renderForm();
    const concerns = screen.getByLabelText(text("en", "concernsLabel"));
    const notes = screen.getByLabelText(text("en", "notesLabel"));
    expect((concerns as HTMLInputElement).required).toBe(false);
    expect((notes as HTMLInputElement).required).toBe(false);
    expect(notes.getAttribute("placeholder")).toBe(
      text("en", "notesPlaceholder"),
    );
    fireEvent.change(notes, { target: { value: "Prints please" } });
    expect(screen.getByDisplayValue("Prints please")).toBeTruthy();
  });

  it("F-14 AC-015 never preticks the 18-or-older box and marks it required", () => {
    renderForm();
    const box = screen.getByLabelText(/I am 18 or older/);
    expect(box).toHaveProperty("checked", false);
    expect((box as HTMLInputElement).required).toBe(true);
    expect(screen.getByText(/I am 18 or older/).textContent).toContain("*");
    fireEvent.click(box);
    expect(box).toHaveProperty("checked", true);
  });

  it("F-14 AC-016 checks the code on leaving the field and shows the percent from the form data, not a name", async () => {
    const fetchMock = stubReferral({ valid: true, discountPercent: 15 });
    renderForm();
    const field = screen.getByLabelText(text("en", "referralLabel"));
    fireEvent.change(field, { target: { value: "maya10" } });
    fireEvent.blur(field);
    await waitFor(() => expect(screen.getByText("15% off")).toBeTruthy());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("/api/book/referral-code");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ code: "maya10" });
  });

  it("F-14 AC-016 shows the percent in Spanish", async () => {
    stubReferral({ valid: true, discountPercent: 15 });
    renderForm("es");
    const field = screen.getByLabelText(text("es", "referralLabel"));
    fireEvent.change(field, { target: { value: "MAYA10" } });
    fireEvent.blur(field);
    await waitFor(() =>
      expect(screen.getByText("15% de descuento")).toBeTruthy(),
    );
  });

  it("F-14 AC-019 says the code is not valid and clears the message when it is edited", async () => {
    stubReferral({ valid: false, discountPercent: 0 });
    renderForm();
    const field = screen.getByLabelText(text("en", "referralLabel"));
    fireEvent.change(field, { target: { value: "NOPE" } });
    fireEvent.blur(field);
    await waitFor(() =>
      expect(screen.getByText("This code is not valid.")).toBeTruthy(),
    );
    expect(field.getAttribute("aria-invalid")).toBe("true");
    fireEvent.change(field, { target: { value: "NOPE2" } });
    expect(screen.queryByText("This code is not valid.")).toBeNull();
  });

  it("F-14 AC-018 treats an empty code as valid and does not check it", () => {
    const fetchMock = stubReferral({ valid: false });
    renderForm();
    const field = screen.getByLabelText(text("en", "referralLabel"));
    fireEvent.blur(field);
    fireEvent.change(field, { target: { value: "   " } });
    fireEvent.blur(field);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByText("This code is not valid.")).toBeNull();
    expect((field as HTMLInputElement).required).toBe(false);
  });

  it.each([
    ["a failed answer", () => stubReferral({ error: "rate_limited" }, false)],
    [
      "a network error",
      () =>
        vi.stubGlobal(
          "fetch",
          vi.fn(() => Promise.reject(new Error("x"))),
        ),
    ],
  ])("F-14 AC-019 leaves the code unchecked after %s", async (_name, setup) => {
    setup();
    renderForm();
    const field = screen.getByLabelText(text("en", "referralLabel"));
    fireEvent.change(field, { target: { value: "MAYA10" } });
    fireEvent.blur(field);
    await waitFor(() =>
      expect(screen.getByText(text("en", "referralUnchecked"))).toBeTruthy(),
    );
    expect(screen.queryByText("This code is not valid.")).toBeNull();
  });

  it("F-14 AC-037 keeps the details when the service is switched", () => {
    renderForm();
    fireEvent.change(screen.getByLabelText(/Full name/), {
      target: { value: "Maria Lopez" },
    });
    fireEvent.click(screen.getByRole("radio", { name: /Standard/ }));
    expect(screen.getByDisplayValue("Maria Lopez")).toBeTruthy();
  });

  it("F-14 AC-037 has the same Booking keys in English and Spanish", () => {
    const keys = (value: unknown, prefix = ""): string[] =>
      typeof value === "object" && value !== null
        ? Object.entries(value).flatMap(([k, v]) => keys(v, `${prefix}${k}.`))
        : [prefix];
    expect(keys(messageAt("es", "Booking")).sort()).toEqual(
      keys(messageAt("en", "Booking")).sort(),
    );
  });
});
