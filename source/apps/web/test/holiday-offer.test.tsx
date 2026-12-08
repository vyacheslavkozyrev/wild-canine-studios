import { cleanup, screen, within } from "@testing-library/react";
import type { PublicHolidayOffer } from "@wcs/server";
import { afterEach, describe, expect, it } from "vitest";
import { HolidayOffer } from "../components/holiday/holiday-offer";
import { messageAt, renderInLocale } from "./intl-helpers";

afterEach(cleanup);

const offer: PublicHolidayOffer = {
  deliveryDate: "2026-12-19",
  dates: [
    {
      id: "a",
      date: "2026-12-05",
      startTime: "10:00",
      endTime: "14:00",
      slotMinutes: 20,
      deliveryDate: "2026-12-12",
    },
    {
      id: "b",
      date: "2026-12-12",
      startTime: "09:00",
      endTime: "13:20",
      slotMinutes: 20,
      deliveryDate: "2026-12-19",
    },
  ],
};

describe("F-12 holiday band", () => {
  it("F-12 AC-020 shows the heading, the dates with their time range, the delivery date and the booking link in English", () => {
    renderInLocale("en", <HolidayOffer offer={offer} />);
    const band = screen.getByRole("region", { name: "Holiday mini sessions" });
    expect(
      within(band).getByRole("heading", { name: "Holiday mini sessions" }),
    ).toBeTruthy();
    const items = within(band)
      .getAllByRole("listitem")
      .map((li) => li.textContent);
    expect(items).toEqual([
      "Saturday, December 5 from 10:00 AM to 2:00 PM",
      "Saturday, December 12 from 9:00 AM to 1:20 PM",
    ]);
    expect(
      within(band).getByText("Photos delivered by December 19"),
    ).toBeTruthy();
    expect(
      within(band)
        .getByRole("link", { name: "Book a holiday mini" })
        .getAttribute("href"),
    ).toBe("/book");
  });

  it("F-12 AC-021 formats the dates and times in Spanish and links to the Spanish booking page", () => {
    renderInLocale("es", <HolidayOffer offer={offer} />);
    const items = screen.getAllByRole("listitem").map((li) => li.textContent);
    expect(items[0]).toContain("sábado, 5 de diciembre");
    expect(items[0]).toBe("sábado, 5 de diciembre, de 10:00 a 14:00");
    expect(
      screen.getByText(/Fotos entregadas antes del 19 de diciembre/),
    ).toBeTruthy();
    const link = screen.getByRole("link", {
      name: "Reservar una mini de temporada",
    });
    expect(link.getAttribute("href")).toMatch(/^\/es\//);
  });

  it("F-12 AC-021 keeps the same message keys in both languages", () => {
    const en = messageAt("en", "HolidayOffer") as Record<string, string>;
    const es = messageAt("es", "HolidayOffer") as Record<string, string>;
    expect(Object.keys(es).sort()).toEqual(Object.keys(en).sort());
  });
});
