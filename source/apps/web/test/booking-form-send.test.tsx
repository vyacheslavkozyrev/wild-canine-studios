import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { HONEYPOT_FIELD as SERVER_HONEYPOT_FIELD } from "@wcs/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BookingForm } from "../components/book/booking-form";
import type { FormData } from "../components/book/form-types";
import {
  buildRequestBody,
  FORM_ERROR_CODES,
  HONEYPOT_FIELD,
} from "../components/book/use-send-request";
import { messageAt, renderInLocale } from "./intl-helpers";
import { formTexts } from "./release-fixtures";

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh }),
}));

beforeEach(() => refresh.mockClear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const data: FormData = {
  services: [
    {
      id: "holiday-mini",
      name: { en: "Holiday mini", es: "Mini de temporada" },
      priceCents: 10000,
      kind: "holiday",
    },
    {
      id: "standard",
      name: { en: "Standard", es: "Estándar" },
      priceCents: 20000,
      kind: "any_date",
    },
  ],
  holidaySlots: [
    {
      holidayDateId: "hd-1",
      date: "2026-12-11",
      startTime: "10:00",
      endTime: "10:40",
      deliveryDate: "2026-12-18",
    },
  ],
  discountPercent: 10,
  serviceArea: { en: "Near Buffalo Grove.", es: "Cerca de Buffalo Grove." },
  texts: formTexts,
};

const text = (
  locale: string,
  key: string,
  values: Record<string, string> = {},
) =>
  Object.entries(values).reduce(
    (out, [k, v]) => out.replace(`{${k}}`, v),
    String(messageAt(locale, `Booking.${key}`)),
  );

function renderForm(serviceId = "standard", locale = "en", email?: string) {
  return renderInLocale(
    locale,
    <BookingForm
      data={data}
      initialServiceId={serviceId}
      email={email}
      intro={<p>The page intro</p>}
    />,
  );
}

const field = (name: string) =>
  document.querySelector<HTMLInputElement>(
    `[name="${name}"]`,
  ) as HTMLInputElement;

function fillStandard() {
  fireEvent.change(field("choiceDate1"), { target: { value: "2027-06-20" } });
  fireEvent.click(
    document.querySelector('[name="choiceBand1"][value="midday"]') as Element,
  );
  fireEvent.change(field("location"), { target: { value: "Busse Woods" } });
  fireEvent.change(field("name"), { target: { value: "Maria Lopez" } });
  fireEvent.change(field("email"), { target: { value: "maria@example.com" } });
  fireEvent.change(field("phone"), { target: { value: "(847) 555-0134" } });
  fireEvent.change(field("pet1name"), { target: { value: "Biscuit" } });
  fireEvent.change(field("pet1breed"), { target: { value: "Golden" } });
  fireEvent.change(field("pet1age"), { target: { value: "3 years" } });
  fireEvent.change(field("signatureName"), {
    target: { value: "Maria Lopez" },
  });
  fireEvent.click(field("signatureConsent"));
}

const submit = () =>
  fireEvent.submit(document.querySelector("form") as HTMLFormElement);

const answer = (status: number, body: unknown) =>
  Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );

function stubSend(status: number, body: unknown) {
  const fetchMock = vi.fn<typeof fetch>(() => answer(status, body));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const sentBody = (fetchMock: ReturnType<typeof stubSend>) =>
  JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as Record<
    string,
    unknown
  >;

describe("F-14 booking form, sending", () => {
  it("F-14 AC-017 sends the form's state to the booking route", async () => {
    const fetchMock = stubSend(200, { bookingId: "b1" });
    renderForm();
    fillStandard();
    submit();
    await screen.findByText(text("en", "receiptThanks"));
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/book");
    expect(sentBody(fetchMock)).toEqual({
      serviceId: "standard",
      preferredChoices: [{ date: "2027-06-20", band: "midday" }],
      client: {
        name: "Maria Lopez",
        email: "maria@example.com",
        phone: "(847) 555-0134",
      },
      location: "Busse Woods",
      pets: [{ name: "Biscuit", breed: "Golden", age: "3 years" }],
      concerns: "",
      notes: "",
      referralCode: "",
      adultConfirmed: true,
      rulesAccepted: false,
      rulesTextVersion: "v0.1",
      signature: { fullName: "Maria Lopez", consent: true },
      childrenFirstNames: [],
      otherAdults: [],
      language: "en",
      website: "",
    });
  });

  it("F-14 AC-017 sends a holiday slot as holidayDateId and startTime", () => {
    const state = {
      serviceId: "holiday-mini",
      choices: [{ id: 1, date: "", band: "" as const }],
      nextChoiceId: 2,
      slotKey: "2026-12-11T10:00",
      location: "x",
      name: "n",
      email: "e@example.com",
      phone: "1",
      pets: [],
      nextPetId: 1,
      concerns: "",
      referralCode: "",
      referralStatus: "idle" as const,
      notes: "",
      rulesAccepted: true,
      releaseChoice: "" as const,
      partnerShare: false,
      partnerName: "",
      childPresent: false,
      children: [{ id: 1, name: "" }],
      nextChildId: 2,
      adults: [],
      nextAdultId: 1,
      signatureName: "",
      signatureConsent: true,
    };
    const body = buildRequestBody(
      state,
      "es",
      data.services[0],
      data.holidaySlots,
      "",
      formTexts,
    );
    expect(body.holidaySlot).toEqual({
      holidayDateId: "hd-1",
      startTime: "10:00",
    });
    expect(body).not.toHaveProperty("preferredChoices");
    expect(body.language).toBe("es");
  });

  it("F-14 AC-034 has a hidden honeypot field, out of the tab order, that is sent as filled", async () => {
    const fetchMock = stubSend(200, { bookingId: "b1" });
    renderForm();
    const trap = field("website");
    expect(trap.tabIndex).toBe(-1);
    expect(trap.autocomplete).toBe("off");
    const wrapper = trap.closest("[aria-hidden='true']");
    expect(wrapper).not.toBeNull();
    expect(wrapper?.hasAttribute("inert")).toBe(true);
    fillStandard();
    fireEvent.change(trap, { target: { value: "spam" } });
    submit();
    await screen.findByText(text("en", "receiptThanks"));
    expect(sentBody(fetchMock).website).toBe("spam");
  });

  it("F-14 AC-034 the client's honeypot name is the server's", () => {
    expect(HONEYPOT_FIELD).toBe(SERVER_HONEYPOT_FIELD);
  });

  it("F-14 AC-017 a refusal for a path no control carries is told in the summary", async () => {
    stubSend(400, { error: "invalid_input", path: ["somethingElse"] });
    renderForm();
    fillStandard();
    submit();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(text("en", "errorSummary"));
    expect(document.querySelector("[id^='error-']")).toBeNull();
  });

  it("F-14 AC-024 the page intro is shown with the form and gives way to the receipt", async () => {
    stubSend(200, { bookingId: "b1" });
    renderForm();
    expect(screen.getByText("The page intro")).toBeDefined();
    fillStandard();
    submit();
    await screen.findByText(text("en", "receiptThanks"));
    expect(screen.queryByText("The page intro")).toBeNull();
  });

  it("F-14 AC-017 requires the service, and a refusal of it shows an error beside the service", async () => {
    stubSend(400, { error: "required", path: ["serviceId"] });
    renderForm("");
    expect(
      screen
        .getAllByRole("radio", { name: /Standard/ })[0]
        ?.hasAttribute("required"),
    ).toBe(true);
    submit();
    const message = await screen.findByText(
      text("en", "errors.field.serviceId.required"),
    );
    expect(message.id).toBe("error-serviceId");
    const radio = screen.getAllByRole("radio", { name: /Standard/ })[0];
    expect(radio?.getAttribute("aria-describedby")).toContain(
      "error-serviceId",
    );
    expect(document.activeElement).toBe(field("service"));
  });

  it("F-14 AC-017 leaves the checks to the form, so the browser's own pop-up never replaces the message", () => {
    renderForm();
    expect(document.querySelector("form")?.noValidate).toBe(true);
  });

  it("F-14 AC-017 a refusal of the session rules shows an error and marks the checkbox invalid", async () => {
    stubSend(400, { error: "required", path: ["rulesAccepted"] });
    renderForm();
    fillStandard();
    submit();
    const box = field("rulesAccepted");
    await screen.findByText(text("en", "errors.field.rulesAccepted.any"));
    expect(box.getAttribute("aria-invalid")).toBe("true");
    expect(box.getAttribute("aria-describedby")).toContain(
      "error-rulesAccepted",
    );
    expect(document.activeElement).toBe(box);
  });

  it.each([
    ["required", ["client", "name"], "name", "errors.field.name.any"],
    ["invalid_email", ["client", "email"], "email", "errors.field.email.any"],
    ["invalid_phone", ["client", "phone"], "phone", "errors.field.phone.any"],
    ["required", ["location"], "location", "errors.field.location.any"],
    [
      "required",
      ["pets", 0, "breed"],
      "pet1breed",
      "errors.field.petBreed.any",
    ],
    [
      "time_in_past",
      ["preferredChoices", 0, "date"],
      "choiceDate1",
      "errors.field.date.any",
    ],
    [
      "referral_code_invalid",
      ["referralCode"],
      "referralCode",
      "errors.field.referralCode.any",
    ],
    [
      "age_not_confirmed",
      ["adultConfirmed"],
      "signatureConsent",
      "errors.field.consent.any",
    ],
  ])(
    "F-14 AC-017 shows %s beside %j, focuses it, keeps the values and shows the summary",
    async (code, path, name, key) => {
      stubSend(400, { error: code, path });
      renderForm();
      fillStandard();
      submit();
      const messages = await screen.findAllByText(text("en", key));
      const shown = messages.find((m) => m.id.startsWith("error-"));
      expect(shown).toBeDefined();
      expect(document.activeElement).toBe(field(name));
      expect(field(name).getAttribute("aria-describedby")).toContain(shown?.id);
      expect(field(name).getAttribute("aria-invalid")).toBe("true");
      expect((field("location") as HTMLInputElement).value).toBe("Busse Woods");
      expect(screen.getByRole("alert").textContent).toBe(
        text("en", "errorSummary"),
      );
    },
  );

  it.each(["en", "es"])(
    "F-14 AC-017 has a message in %s for every code the route can return, none with a value",
    (locale) => {
      for (const code of FORM_ERROR_CODES) {
        const message = messageAt(locale, `Booking.errors.generic.${code}`);
        expect(typeof message).toBe("string");
        expect(String(message)).not.toMatch(/[{}]/);
      }
    },
  );

  it("F-14 AC-027 shows Sending…, disables the button and sends once", async () => {
    let finish: (response: Response) => void = () => undefined;
    const fetchMock = vi.fn(
      () => new Promise<Response>((resolve) => (finish = resolve)),
    );
    vi.stubGlobal("fetch", fetchMock);
    renderForm("standard", "es");
    fillStandard();
    submit();
    const button = await screen.findByRole("button", {
      name: text("es", "sending"),
    });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("status").textContent).toBe(
      text("es", "sendingStatus"),
    );
    submit();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(async () => {
      finish(
        new Response(JSON.stringify({ bookingId: "b1" }), { status: 200 }),
      );
    });
    await screen.findByText(text("es", "receiptThanks"));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("F-14 AC-031 a taken slot shows the message, clears the choice and reloads the slots", async () => {
    stubSend(409, { error: "slot_taken" });
    renderForm("holiday-mini");
    const slot = screen.getByRole("radio", { name: /10:00/ });
    fireEvent.click(slot);
    expect((slot as HTMLInputElement).checked).toBe(true);
    fireEvent.change(field("location"), { target: { value: "Busse Woods" } });
    submit();
    await screen.findByText(text("en", "slotTaken"));
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(
      (screen.getByRole("radio", { name: /10:00/ }) as HTMLInputElement)
        .checked,
    ).toBe(false);
    expect(field("location").value).toBe("Busse Woods");
  });

  it.each([
    ["a failed write", 503, { error: "unavailable" }],
    ["a server error", 500, {}],
    ["a body that is too large", 413, { error: "too_large" }],
  ])(
    "F-14 AC-029 %s shows the failure message with the button enabled and the values kept",
    async (_name, status, body) => {
      stubSend(status, body);
      renderForm();
      fillStandard();
      submit();
      await screen.findByText(text("en", "sendFailedTitle"));
      expect(screen.getByText(text("en", "sendFailedText"))).toBeTruthy();
      expect(
        (
          screen.getByRole("button", {
            name: text("en", "send"),
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(false);
      expect(field("location").value).toBe("Busse Woods");
    },
  );

  it("F-14 AC-029 a network error shows the failure message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new TypeError("down"))),
    );
    renderForm();
    fillStandard();
    submit();
    await screen.findByText(text("en", "sendFailedTitle"));
    expect(field("name").value).toBe("Maria Lopez");
  });

  it("F-14 AC-035 a 429 shows the rate-limit message with the studio email", async () => {
    stubSend(429, { error: "rate_limited" });
    renderForm("standard", "en", "info@example.com");
    fillStandard();
    submit();
    await screen.findByText(text("en", "rateLimitTitle"));
    expect(
      screen.getByText(text("en", "rateLimitText"), { exact: false }),
    ).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "info@example.com" })
        .getAttribute("href"),
    ).toBe("mailto:info@example.com");
    expect(
      (
        screen.getByRole("button", {
          name: text("en", "send"),
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
    expect(field("email").value).toBe("maria@example.com");
  });

  it("F-14 AC-024 the receipt replaces the form with the service, times, pets, location, email and next steps", async () => {
    stubSend(200, { bookingId: "b1" });
    renderForm();
    fillStandard();
    submit();
    await screen.findByText(text("en", "receiptThanks"));
    expect(document.querySelector("form")).toBeNull();
    const receipt = screen.getByRole("region", {
      name: text("en", "receiptThanks"),
    });
    const shown = receipt.textContent ?? "";
    expect(shown).toContain(
      text("en", "receiptSent", { email: "maria@example.com" }),
    );
    for (const part of [
      "Standard",
      "Jun 20, 2027",
      "Midday",
      "Biscuit",
      "Busse Woods",
    ]) {
      expect(shown).toContain(part);
    }
    expect(shown).toContain(text("en", "receiptNext"));
    expect(shown).not.toMatch(/\$\d/);
    expect(document.activeElement?.id).toBe("receipt-title");
  });

  it("F-14 AC-024 the receipt of a holiday slot shows the slot, in Spanish", async () => {
    stubSend(200, { bookingId: "b1" });
    renderForm("holiday-mini", "es");
    fireEvent.click(screen.getByRole("radio", { name: /10:00/ }));
    fireEvent.change(field("location"), { target: { value: "Busse Woods" } });
    fireEvent.change(field("email"), {
      target: { value: "maria@example.com" },
    });
    submit();
    await screen.findByText(text("es", "receiptThanks"));
    const shown = screen.getByRole("region").textContent ?? "";
    expect(shown).toContain(text("es", "receiptSlot"));
    expect(shown).toContain("Mini de temporada");
    expect(shown).toContain("10:00");
  });
});
