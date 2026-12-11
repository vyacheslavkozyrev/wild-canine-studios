import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BookingForm } from "../components/book/booking-form";
import type { FormData } from "../components/book/form-types";
import { messageAt, renderInLocale } from "./intl-helpers";
import { formTexts } from "./release-fixtures";

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  refresh.mockClear();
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

const text = (
  locale: string,
  key: string,
  values: Record<string, string> = {},
) =>
  Object.entries(values).reduce(
    (message, [name, value]) => message.replace(`{${name}}`, value),
    String(messageAt(locale, `Booking.release.${key}`)),
  );

const CHOICES = ["private", "pet_only", "portfolio_only", "full_promotion"];

function renderForm(locale = "en", override: Partial<FormData> = {}) {
  return renderInLocale(
    locale,
    <BookingForm data={{ ...data, ...override }} initialServiceId="standard" />,
  );
}

describe("F-15 booking form, release section", () => {
  it("F-15 AC-001 AC-043 has the section with a heading and labelled fields in both languages", () => {
    for (const locale of ["en", "es"]) {
      renderForm(locale);
      expect(
        screen.getByRole("heading", { name: text(locale, "heading") }),
      ).toBeTruthy();
      const rules = screen.getByLabelText(
        new RegExp(text(locale, "rulesAccept")),
      ) as HTMLInputElement;
      expect(rules.type).toBe("checkbox");
      expect(
        screen.getByRole("group", {
          name: new RegExp(text(locale, "choiceLegend").slice(0, 20)),
        }),
      ).toBeTruthy();
      cleanup();
    }
  });

  it("F-15 AC-001 the two message files have the same release keys", () => {
    const keys = (value: unknown, prefix = ""): string[] =>
      typeof value === "object" && value !== null
        ? Object.entries(value).flatMap(([k, v]) => keys(v, `${prefix}${k}.`))
        : [prefix];
    expect(keys(messageAt("es", "Booking.release")).sort()).toEqual(
      keys(messageAt("en", "Booking.release")).sort(),
    );
  });

  it("F-15 AC-002 shows the rules summary and links to the booking policies and the liability text", () => {
    renderForm();
    expect(screen.getByText(text("en", "rulesTitle"))).toBeTruthy();
    const booking = screen.getByRole("link", { name: "Booking policies" });
    const liability = screen.getByRole("link", { name: "Liability" });
    expect(booking.getAttribute("href")).toBe("/policies/booking");
    expect(liability.getAttribute("href")).toBe("/policies/liability");
  });

  it("F-15 AC-002 a read failure shows an error with Try again and a disabled Send with its reason", () => {
    renderForm("en", { texts: null });
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain(text("en", "unavailable"));
    fireEvent.click(screen.getByRole("button", { name: text("en", "retry") }));
    expect(refresh).toHaveBeenCalledTimes(1);
    const send = screen.getByRole("button", { name: /^Send request$/ });
    expect((send as HTMLButtonElement).disabled).toBe(true);
    expect(send.getAttribute("aria-describedby")).toBe("send-reason-texts");
    expect(screen.getByText(text("en", "sendDisabledNoTexts"))).toBeTruthy();
    expect(screen.queryByRole("radio", { name: /Private/ })).toBeNull();
  });

  it("F-15 AC-003 the rules box is not preticked", () => {
    renderForm();
    const rules = screen.getByLabelText(
      new RegExp(text("en", "rulesAccept")),
    ) as HTMLInputElement;
    expect(rules.checked).toBe(false);
    fireEvent.click(rules);
    expect(rules.checked).toBe(true);
  });

  it("F-15 AC-005 lists the four choices with their descriptions and none selected", () => {
    renderForm();
    const radios = screen.getAllByRole("radio", {
      name: /Private|Pet only|Portfolio only|Full promotion/,
    }) as HTMLInputElement[];
    expect(radios.map((r) => r.value)).toEqual(CHOICES);
    expect(radios.every((r) => !r.checked)).toBe(true);
    expect(screen.getByText("Do not publish any photo.")).toBeTruthy();
    fireEvent.click(radios[2] as HTMLInputElement);
    expect(radios.map((r) => r.checked)).toEqual([false, false, true, false]);
  });

  it("F-15 AC-006 the partner box starts unticked; ticking it shows a required name field", () => {
    renderForm();
    const partner = screen.getByLabelText(
      text("en", "partnerLabel"),
    ) as HTMLInputElement;
    expect(partner.checked).toBe(false);
    expect(
      screen.queryByLabelText(new RegExp(text("en", "partnerNameLabel"))),
    ).toBeNull();
    fireEvent.click(partner);
    const name = screen.getByLabelText(
      new RegExp(text("en", "partnerNameLabel")),
    ) as HTMLInputElement;
    expect(name.required).toBe(true);
    expect(name.maxLength).toBe(200);
    fireEvent.change(name, { target: { value: "Happy Tails" } });
    fireEvent.click(partner);
    expect(
      screen.queryByLabelText(new RegExp(text("en", "partnerNameLabel"))),
    ).toBeNull();
    // Unticking cleared the name: ticking again starts empty.
    fireEvent.click(partner);
    expect(
      (
        screen.getByLabelText(
          new RegExp(text("en", "partnerNameLabel")),
        ) as HTMLInputElement
      ).value,
    ).toBe("");
  });

  it("F-15 AC-007 Tab stays inside the dialog and focus starts on Close", () => {
    renderForm();
    fireEvent.click(
      screen.getByRole("button", {
        name: `${text("en", "readRelease")} (version v0.2)`,
      }),
    );
    const dialog = screen.getByRole("dialog");
    const close = screen.getByRole("button", { name: "Close" });
    expect(document.activeElement).toBe(close);
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    const scroll = dialog.querySelector<HTMLElement>("[tabindex]");
    fireEvent.keyDown(dialog, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(scroll);
    fireEvent.keyDown(dialog, { key: "Tab" });
    expect(document.activeElement).toBe(close);
  });

  it("F-15 AC-007 opens the full release text with its version, and Close returns to the form", async () => {
    renderForm();
    const open = screen.getByRole("button", {
      name: `${text("en", "readRelease")} (version v0.2)`,
    });
    fireEvent.click(open);
    const dialog = screen.getByRole("dialog", { name: "Photo release" });
    expect(dialog.textContent).toContain("Version v0.2");
    expect(dialog.textContent).toContain("no home address is published");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(open));
  });

  it("F-15 AC-007 the dialog shows the text in the page language and Escape closes it", () => {
    renderForm("es");
    fireEvent.click(
      screen.getByRole("button", {
        name: `${text("es", "readRules")} (versión v0.1)`,
      }),
    );
    const dialog = screen.getByRole("dialog", { name: "Reglas de la sesión" });
    expect(dialog.textContent).toContain("Quédese con su mascota");
    expect(dialog.textContent).toContain("Versión v0.1");
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("F-15 AC-004 sends the versions shown and the choice made", async () => {
    const fetchMock = vi.fn<typeof fetch>(() =>
      Promise.resolve(new Response("{}", { status: 400 })),
    );
    vi.stubGlobal("fetch", fetchMock);
    renderForm();
    fireEvent.click(
      screen.getByLabelText(new RegExp(text("en", "rulesAccept"))),
    );
    fireEvent.click(screen.getByRole("radio", { name: /Portfolio only/ }));
    fireEvent.click(screen.getByLabelText(text("en", "partnerLabel")));
    fireEvent.change(
      screen.getByLabelText(new RegExp(text("en", "partnerNameLabel"))),
      { target: { value: "Happy Tails" } },
    );
    fireEvent.submit(document.querySelector("form") as HTMLFormElement);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const body = JSON.parse(
      String(fetchMock.mock.calls[0]?.[1]?.body),
    ) as Record<string, unknown>;
    expect(body).toMatchObject({
      rulesAccepted: true,
      rulesTextVersion: "v0.1",
      release: {
        choice: "portfolio_only",
        partnerSharing: { share: true, partnerName: "Happy Tails" },
        releaseTextVersion: "v0.2",
      },
    });
  });
});
