import { cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Receipt } from "../components/book/receipt";
import type { BookingFormState } from "../components/book/form-types";
import { messageAt, renderInLocale } from "./intl-helpers";

afterEach(cleanup);

const text = (
  locale: string,
  key: string,
  values: Record<string, string> = {},
) =>
  Object.entries(values).reduce(
    (out, [k, v]) => out.replace(`{${k}}`, v),
    String(messageAt(locale, `Booking.${key}`)),
  );

const base: BookingFormState = {
  serviceId: "standard",
  choices: [{ id: 1, date: "2027-06-20", band: "midday" }],
  nextChoiceId: 2,
  slotKey: "",
  location: "Busse Woods",
  name: "Maya",
  email: "maya@example.com",
  phone: "1",
  pets: [{ id: 1, name: "Biscuit", breed: "Lab", age: "3" }],
  nextPetId: 2,
  concerns: "",
  referralCode: "",
  referralStatus: "idle",
  notes: "",
  rulesAccepted: true,
  releaseChoice: "portfolio_only",
  partnerShare: true,
  partnerName: "Happy Tails Rescue",
  childPresent: true,
  children: [{ id: 1, name: "Lia" }],
  nextChildId: 2,
  adults: [
    { id: 1, name: "Dana Miller", email: "dana@example.com" },
    { id: 2, name: "Sam Miller", email: "sam@example.com" },
  ],
  nextAdultId: 3,
  signatureName: "Maya",
  signatureConsent: true,
};

const show = (locale: string, state: BookingFormState) => {
  renderInLocale(
    locale,
    <Receipt
      state={state}
      service={undefined}
      serviceName="Standard"
      slots={[]}
    />,
  );
  return document.body.textContent ?? "";
};

describe("F-15 AC-017 the receipt", () => {
  it.each(["en", "es"])(
    "F-15 AC-017 shows the release choice, the copy on its way and the adults who must sign (%s)",
    (locale) => {
      const shown = show(locale, base);
      const choice = String(
        messageAt(locale, "Booking.release.choices.portfolio_only.title"),
      );
      expect(shown).toContain(choice);
      expect(shown).toContain(
        text(locale, "receiptPartner", { name: "Happy Tails Rescue" }),
      );
      expect(shown).toContain(text(locale, "receiptParent"));
      expect(shown).toContain(text(locale, "receiptCopy"));
      expect(shown).toContain(
        text(locale, "receiptAdultsLine", { names: "Dana Miller, Sam Miller" }),
      );
      expect(shown).toContain(text(locale, "receiptAdultsWarning"));
    },
  );

  it("F-15 AC-017 leaves out the adults lines when no other adult was named", () => {
    const shown = show("en", {
      ...base,
      adults: [],
      partnerShare: false,
      childPresent: false,
    });
    expect(shown).not.toContain(text("en", "receiptAdultsWarning"));
    expect(shown).not.toContain(text("en", "receiptAdults"));
    expect(shown).not.toContain(text("en", "receiptParent"));
    expect(shown).toContain(text("en", "receiptCopy"));
  });
});
