import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BookingForm } from "../components/book/booking-form";
import type { FormData, FormSlot } from "../components/book/form-types";
import { messageAt, renderInLocale } from "./intl-helpers";
import { formTexts } from "./release-fixtures";

vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh: () => undefined }),
}));

afterEach(cleanup);

const slot = (
  date: string,
  startTime: string,
  endTime: string,
  deliveryDate: string,
): FormSlot => ({
  holidayDateId: `hd-${date}`,
  date,
  startTime,
  endTime,
  deliveryDate,
});

const SLOTS = [
  slot("2026-12-11", "10:00", "10:40", "2026-12-18"),
  slot("2026-12-11", "13:00", "13:40", "2026-12-18"),
  slot("2026-12-12", "09:00", "09:40", "2026-12-19"),
];

const data = (holidaySlots: readonly FormSlot[]): FormData => ({
  services: [
    {
      id: "holiday-mini",
      name: { en: "Holiday mini", es: "Mini de temporada" },
      priceCents: 10000,
      kind: "holiday",
    },
    {
      id: "gotcha-day",
      name: { en: "Gotcha Day", es: "Día de adopción" },
      priceCents: 17500,
      kind: "any_date",
    },
    {
      id: "standard",
      name: { en: "Standard", es: "Estándar" },
      priceCents: 20000,
      kind: "any_date",
    },
  ],
  holidaySlots,
  discountPercent: 10,
  serviceArea: { en: "Area", es: "Zona" },
  texts: formTexts,
});

function text(locale: string, key: string): string {
  return String(messageAt(locale, `Booking.${key}`));
}

function renderForm(
  locale: string,
  holidaySlots: readonly FormSlot[] = SLOTS,
  initial?: string,
) {
  return renderInLocale(
    locale,
    <BookingForm data={data(holidaySlots)} initialServiceId={initial} />,
  );
}

function pick(name: string) {
  fireEvent.click(screen.getByRole("radio", { name: new RegExp(name) }));
}

const sendButton = (locale = "en") =>
  screen.getByRole("button", {
    name: text(locale, "send"),
  }) as HTMLButtonElement;

describe("F-14 the time part of the booking form", () => {
  it("F-14 AC-005 a service that takes any date shows one choice with the four bands", () => {
    renderForm("en", SLOTS, "standard");
    const dates = screen.getAllByLabelText(/^Date/);
    expect(dates).toHaveLength(1);
    expect((dates[0] as HTMLInputElement).type).toBe("date");
    expect(
      ["Morning", "Midday", "Afternoon", "Golden hour"].map(
        (band) =>
          (screen.getByRole("radio", { name: band }) as HTMLInputElement).type,
      ),
    ).toEqual(["radio", "radio", "radio", "radio"]);
    expect(screen.queryByRole("button", { name: /^Remove/ })).toBeNull();
  });

  it("F-14 AC-005 adds up to three choices and removes one without moving the others' values", () => {
    renderForm("en", SLOTS, "gotcha-day");
    const add = () =>
      fireEvent.click(
        screen.getByRole("button", { name: "+ Add another choice" }),
      );
    add();
    add();
    expect(
      screen.queryByRole("button", { name: "+ Add another choice" }),
    ).toBeNull();
    const dates = () => screen.getAllByLabelText(/^Date/) as HTMLInputElement[];
    expect(dates()).toHaveLength(3);
    fireEvent.change(dates()[0] as HTMLInputElement, {
      target: { value: "2027-06-20" },
    });
    fireEvent.change(dates()[1] as HTMLInputElement, {
      target: { value: "2027-06-27" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Remove choice 1" }));
    expect(dates().map((d) => d.value)).toEqual(["2027-06-27", ""]);
    expect(
      screen.getByRole("button", { name: "+ Add another choice" }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Remove choice 1" }));
    expect(dates()).toHaveLength(1);
    expect(screen.queryByRole("button", { name: /^Remove/ })).toBeNull();
  });

  it("F-14 AC-005 a band is chosen per choice", () => {
    renderForm("en", SLOTS, "standard");
    fireEvent.click(
      screen.getByRole("button", { name: "+ Add another choice" }),
    );
    const groups = screen.getAllByRole("group", { name: /^Time of day/ });
    expect(groups).toHaveLength(2);
    fireEvent.click(within(groups[1] as HTMLElement).getByLabelText("Midday"));
    expect(
      (
        within(groups[0] as HTMLElement).getByLabelText(
          "Midday",
        ) as HTMLInputElement
      ).checked,
    ).toBe(false);
    expect(
      (
        within(groups[1] as HTMLElement).getByLabelText(
          "Midday",
        ) as HTMLInputElement
      ).checked,
    ).toBe(true);
  });

  it.each(["en", "es"])(
    "F-14 AC-007 %s: the Holiday mini lists only the free slots, with the delivery date, and takes one",
    (locale) => {
      renderForm(locale);
      pick(locale === "en" ? "Holiday mini" : "Mini de temporada");
      expect(screen.queryByLabelText(/^(Date|Fecha)/)).toBeNull();
      const slots = screen
        .getAllByRole("radio")
        .filter((r) => r.getAttribute("name") === "slot");
      expect(slots).toHaveLength(3);
      expect(slots[0]?.closest("label")?.textContent).toContain(
        locale === "en" ? "Fri, Dec 11" : "vie",
      );
      expect(slots[0]?.closest("label")?.textContent).toContain(
        locale === "en" ? "Photos by Dec 18" : "Fotos listas el 18 dic",
      );
      fireEvent.click(slots[1] as HTMLElement);
      fireEvent.click(slots[2] as HTMLElement);
      expect(slots.map((s) => (s as HTMLInputElement).checked)).toEqual([
        false,
        false,
        true,
      ]);
      expect(sendButton(locale).disabled).toBe(false);
    },
  );

  it.each(["en", "es"])(
    "F-14 AC-008 %s: with no free slot the Holiday mini shows the message and a disabled button with its reason",
    (locale) => {
      renderForm(locale, []);
      pick(locale === "en" ? "Holiday mini" : "Mini de temporada");
      expect(screen.getByRole("status").textContent).toBe(
        text(locale, "slotsNone"),
      );
      const button = sendButton(locale);
      expect(button.disabled).toBe(true);
      const reason = document.getElementById(
        button.getAttribute("aria-describedby") ?? "",
      );
      expect(reason?.textContent).toBe(text(locale, "sendDisabledNoSlots"));
    },
  );

  it("F-14 AC-008 the other services are unaffected when no slot is free", () => {
    renderForm("en", []);
    pick("Standard");
    expect(screen.queryByRole("status")).toBeNull();
    expect(sendButton().disabled).toBe(false);
    expect(screen.getAllByLabelText(/^Date/)).toHaveLength(1);
  });

  it("F-14 AC-010 switching the service swaps the time part and keeps the entered values", () => {
    renderForm("en", SLOTS, "standard");
    fireEvent.change(screen.getByLabelText(/^Date/), {
      target: { value: "2027-06-20" },
    });
    fireEvent.click(screen.getByLabelText("Golden hour"));
    pick("Holiday mini");
    expect(screen.queryByLabelText(/^Date/)).toBeNull();
    fireEvent.click(
      screen.getAllByRole("radio", { name: /Dec 12/ })[0] as HTMLElement,
    );
    pick("Gotcha Day");
    expect((screen.getByLabelText(/^Date/) as HTMLInputElement).value).toBe(
      "2027-06-20",
    );
    expect(
      (screen.getByLabelText("Golden hour") as HTMLInputElement).checked,
    ).toBe(true);
    pick("Holiday mini");
    expect(
      (screen.getByRole("radio", { name: /Dec 12/ }) as HTMLInputElement)
        .checked,
    ).toBe(true);
  });

  it.each(["en", "es"])(
    "F-14 AC-037 %s: the time fields have visible labels and the texts come from the message files",
    (locale) => {
      renderForm(locale, SLOTS, "standard");
      expect(screen.getByText(text(locale, "datesLegend"))).toBeTruthy();
      expect(screen.getByText(text(locale, "datesHint"))).toBeTruthy();
      expect(
        screen.getByLabelText(new RegExp(`^${text(locale, "dateLabel")}`)),
      ).toBeTruthy();
      expect(
        screen.getByLabelText(text(locale, "band.golden_hour")),
      ).toBeTruthy();
      expect(
        screen.getByRole("button", { name: text(locale, "addChoice") }),
      ).toBeTruthy();
    },
  );
});
