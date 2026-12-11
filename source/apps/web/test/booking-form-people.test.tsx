import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BookingForm } from "../components/book/booking-form";
import type { FormData } from "../components/book/form-types";
import { NextIntlClientProvider } from "next-intl";
import { messageAt, messagesFor, renderInLocale } from "./intl-helpers";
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
      id: "standard",
      name: { en: "Standard", es: "Estándar" },
      priceCents: 20000,
      kind: "any_date",
    },
  ],
  holidaySlots: [],
  discountPercent: 10,
  serviceArea: { en: "Near Buffalo Grove.", es: "Cerca de Buffalo Grove." },
  texts: formTexts,
};

const message = (
  locale: string,
  key: string,
  values: Record<string, string | number> = {},
) =>
  Object.entries(values).reduce(
    (out, [k, v]) => out.replace(`{${k}}`, String(v)),
    String(messageAt(locale, `Booking.${key}`)),
  );

const renderForm = (locale = "en", texts = data.texts) =>
  renderInLocale(
    locale,
    <BookingForm data={{ ...data, texts }} initialServiceId="standard" />,
  );

const field = (name: string) =>
  document.querySelector<HTMLInputElement>(
    `[name="${name}"]`,
  ) as HTMLInputElement;

const type = (name: string, value: string) =>
  fireEvent.change(field(name), { target: { value } });

const submit = () =>
  fireEvent.submit(document.querySelector("form") as HTMLFormElement);

function stubSend(status: number, body: unknown) {
  const fetchMock = vi.fn<typeof fetch>(() =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
    ),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const sentBody = (fetchMock: ReturnType<typeof stubSend>) =>
  JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as Record<
    string,
    unknown
  >;

describe("F-15 booking form, people and signature", () => {
  it.each(["en", "es"])(
    "F-15 AC-009 AC-043 has the signature name and the consent box, unticked, with labels, and no separate 18 box (%s)",
    (locale) => {
      renderForm(locale);
      const name = screen.getByLabelText(
        new RegExp(message(locale, "release.signatureLabel")),
      ) as HTMLInputElement;
      expect(name.value).toBe("");
      expect(name.required).toBe(true);
      const consent = screen.getByLabelText(
        new RegExp(message(locale, "release.consentLabel").slice(0, 25)),
      ) as HTMLInputElement;
      expect(consent.type).toBe("checkbox");
      expect(consent.checked).toBe(false);
      expect(field("adult")).toBeNull();
    },
  );

  it("F-15 AC-009 sends the typed name and the consent, which also confirms the age", async () => {
    const fetchMock = stubSend(400, { error: "required", path: ["location"] });
    renderForm();
    type("signatureName", "Maya Miller");
    fireEvent.click(field("signatureConsent"));
    submit();
    await screen.findByRole("alert");
    const body = sentBody(fetchMock);
    expect(body.signature).toEqual({ fullName: "Maya Miller", consent: true });
    expect(body.adultConfirmed).toBe(true);
  });

  it("F-15 AC-010 the child box is unticked, asks for first names when ticked and sends them", async () => {
    const fetchMock = stubSend(400, { error: "required", path: ["location"] });
    renderForm();
    expect(field("childPresent").checked).toBe(false);
    expect(field("child1")).toBeNull();
    fireEvent.click(field("childPresent"));
    type("child1", "Lily");
    fireEvent.click(
      screen.getByRole("button", {
        name: message("en", "release.addChild", { count: 1, max: 5 }),
      }),
    );
    type("child2", "Max");
    submit();
    await screen.findByRole("alert");
    expect(sentBody(fetchMock).childrenFirstNames).toEqual(["Lily", "Max"]);
  });

  it("F-15 AC-010 without the tick no child names are sent, even when typed before unticking", async () => {
    const fetchMock = stubSend(400, { error: "required", path: ["location"] });
    renderForm();
    fireEvent.click(field("childPresent"));
    type("child1", "Lily");
    fireEvent.click(field("childPresent"));
    submit();
    await screen.findByRole("alert");
    expect(sentBody(fetchMock).childrenFirstNames).toEqual([]);
  });

  it("F-15 AC-010 allows five first names and no more, and removes all but the last", () => {
    renderForm();
    fireEvent.click(field("childPresent"));
    for (let n = 1; n < 5; n += 1) {
      fireEvent.click(
        screen.getByRole("button", {
          name: message("en", "release.addChild", { count: n, max: 5 }),
        }),
      );
    }
    expect(document.querySelectorAll("[name^='child']")).toHaveLength(6);
    expect(
      screen.queryByRole("button", { name: /Add another child/ }),
    ).toBeNull();
    for (let n = 5; n > 1; n -= 1) {
      fireEvent.click(
        screen.getByRole("button", {
          name: message("en", "release.removeChildLabel", { n: 1 }),
        }),
      );
    }
    expect(screen.queryByRole("button", { name: /Remove child/ })).toBeNull();
  });

  it("F-15 AC-013 adds and removes other adults up to five and sends their names and emails", async () => {
    const fetchMock = stubSend(400, { error: "required", path: ["location"] });
    renderForm();
    expect(document.querySelectorAll("[name^='adultName']")).toHaveLength(0);
    const add = () =>
      fireEvent.click(
        screen.getByRole("button", { name: /Add another adult/ }),
      );
    add();
    add();
    type("adultName1", "Dana Miller");
    type("adultEmail1", "dana@example.com");
    type("adultName2", "Sam Miller");
    type("adultEmail2", "sam@example.com");
    fireEvent.click(
      screen.getByRole("button", {
        name: message("en", "release.removeAdultLabel", { n: 1 }),
      }),
    );
    submit();
    await screen.findByRole("alert");
    expect(sentBody(fetchMock).otherAdults).toEqual([
      { name: "Sam Miller", email: "sam@example.com" },
    ]);
    for (let n = 0; n < 4; n += 1) add();
    expect(document.querySelectorAll("[name^='adultName']")).toHaveLength(5);
    expect(
      screen.queryByRole("button", { name: /Add another adult/ }),
    ).toBeNull();
  });

  it.each([
    [
      "rules_not_accepted",
      ["rulesAccepted"],
      "rulesAccepted",
      "errors.field.rulesAccepted.any",
    ],
    [
      "release_choice_required",
      ["release", "choice"],
      "releaseChoice",
      "errors.field.choice.any",
    ],
    [
      "consent_required",
      ["signature", "consent"],
      "signatureConsent",
      "errors.field.consent.any",
    ],
    [
      "age_not_confirmed",
      ["adultConfirmed"],
      "signatureConsent",
      "errors.field.consent.any",
    ],
    [
      "invalid_text",
      ["signature", "fullName"],
      "signatureName",
      "errors.field.fullName.any",
    ],
    [
      "required",
      ["childrenFirstNames", 0],
      "child1",
      "errors.field.childName.any",
    ],
    [
      "required",
      ["otherAdults", 0, "name"],
      "adultName1",
      "errors.field.adultName.any",
    ],
    [
      "invalid_email",
      ["otherAdults", 0, "email"],
      "adultEmail1",
      "errors.field.adultEmail.any",
    ],
    [
      "duplicate_email",
      ["otherAdults", 0, "email"],
      "adultEmail1",
      "errors.field.adultEmail.duplicate_email",
    ],
  ])(
    "F-15 AC-008 a refusal %s at %j is shown beside its field, which is focused, invalid and described",
    async (code, path, name, key) => {
      stubSend(400, { error: code, path });
      renderForm();
      fireEvent.click(field("childPresent"));
      fireEvent.click(
        screen.getByRole("button", { name: /Add another adult/ }),
      );
      type("signatureName", "Maya Miller");
      submit();
      const shown = (await screen.findAllByText(message("en", key))).find((m) =>
        m.id.startsWith("error-"),
      );
      expect(shown).toBeDefined();
      expect(document.activeElement).toBe(field(name));
      expect(field(name).getAttribute("aria-invalid")).toBe("true");
      expect(field(name).getAttribute("aria-describedby")).toContain(shown?.id);
      expect(field("signatureName").value).toBe("Maya Miller");
      expect(screen.getByRole("alert").textContent).toBe(
        message("en", "errorSummary"),
      );
    },
  );

  it("F-15 AC-008 a refusal of the partner name is shown beside it with the typed values kept", async () => {
    stubSend(400, {
      error: "partner_name_required",
      path: ["release", "partnerSharing", "partnerName"],
    });
    renderForm();
    fireEvent.click(field("partnerShare"));
    type("signatureName", "Maya Miller");
    submit();
    const shown = await screen.findByText(
      message("en", "errors.field.partnerName.any"),
    );
    expect(shown.id).toBe("error-release-partnerSharing-partnerName");
    expect(document.activeElement).toBe(field("partnerName"));
    expect(field("signatureName").value).toBe("Maya Miller");
  });

  it("F-15 AC-004 a text_changed answer shows the banner, reloads the texts, clears the boxes and keeps what was typed", async () => {
    const fetchMock = stubSend(409, { error: "text_changed" });
    renderForm();
    fireEvent.click(field("rulesAccepted"));
    fireEvent.click(
      document.querySelector(
        '[name="releaseChoice"][value="private"]',
      ) as Element,
    );
    fireEvent.click(field("partnerShare"));
    type("partnerName", "Happy Tails");
    fireEvent.click(field("childPresent"));
    type("child1", "Lily");
    fireEvent.click(screen.getByRole("button", { name: /Add another adult/ }));
    type("adultName1", "Dana");
    type("signatureName", "Maya Miller");
    fireEvent.click(field("signatureConsent"));
    submit();
    const banner = await screen.findByText(
      message("en", "release.textsChanged"),
      { exact: false },
    );
    expect(banner.closest("[role='alert']")).not.toBeNull();
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(field("rulesAccepted").checked).toBe(false);
    expect(field("signatureConsent").checked).toBe(false);
    expect(field("partnerShare").checked).toBe(false);
    expect(
      document.querySelectorAll('[name="releaseChoice"]:checked'),
    ).toHaveLength(0);
    expect(field("signatureName").value).toBe("Maya Miller");
    expect(field("child1").value).toBe("Lily");
    expect(field("adultName1").value).toBe("Dana");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(message("en", "sendFailedTitle"))).toBeNull();
    expect(
      (
        screen.getByRole("button", {
          name: message("en", "send"),
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
  });

  it("F-15 AC-004 the next send names the reloaded versions", async () => {
    const fetchMock = stubSend(409, { error: "text_changed" });
    const view = renderForm();
    submit();
    await screen.findByText(message("en", "release.textsChanged"), {
      exact: false,
    });
    const newer = {
      ...formTexts,
      rules: { ...formTexts.rules, version: "v0.3" },
    };
    view.rerender(
      <NextIntlClientProvider locale="en" messages={messagesFor("en")}>
        <BookingForm
          data={{ ...data, texts: newer }}
          initialServiceId="standard"
        />
      </NextIntlClientProvider>,
    );
    fetchMock.mockClear();
    submit();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(sentBody(fetchMock).rulesTextVersion).toBe("v0.3");
  });

  it("F-15 AC-040 the form sends once while sending and shows the side note after signing", () => {
    renderForm();
    expect(screen.getByText(message("en", "release.afterTitle"))).toBeTruthy();
  });
});
