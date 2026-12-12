import { cleanup, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PayNotice, type PayNoticeKind } from "../components/pay/pay-notice";
import { messageAt, renderInLocale } from "./intl-helpers";

// The client's pay pages as designed (F-16 screens 13 to 18, AC-013, AC-025,
// AC-039, AC-040).

vi.mock("../i18n/navigation", () => ({
  Link: ({
    href,
    ...rest
  }: {
    href: string;
    className?: string;
    children?: React.ReactNode;
  }) => <a href={href} {...rest} />,
}));

afterEach(cleanup);

const kinds: PayNoticeKind[] = [
  "expired",
  "paid",
  "not_found",
  "unavailable",
  "not_configured",
  "done",
  "cancelled",
];
const locales = ["en", "es"] as const;
const text = (locale: string, key: string) => String(messageAt(locale, key));

describe("F-16 the pay notice", () => {
  for (const locale of locales) {
    it.each(kinds)(
      `F-16 AC-039 %s in ${locale}: one h1, the text and the home link`,
      (kind) => {
        renderInLocale(
          locale,
          <PayNotice
            kind={kind}
            firstName="Priya"
            serviceName="Gotcha Day"
            email="studio@example.com"
          />,
        );
        expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
        expect(
          screen.getByRole("heading", {
            name: text(locale, `Pay.states.${kind}.title`),
          }),
        ).toBeTruthy();
        const home = screen.getByRole("link", {
          name: text(locale, "Pay.homeLink"),
        });
        expect(home.getAttribute("href")).toBe("/");
        expect(document.body.textContent).not.toMatch(/\{|\}/);
      },
    );
  }

  it("F-16 AC-013 the paid page greets by first name and service only", () => {
    renderInLocale(
      "en",
      <PayNotice kind="paid" firstName="Priya" serviceName="Gotcha Day" />,
    );
    expect(
      screen.getByText(
        "Hi Priya, your Gotcha Day session is confirmed. A confirmation email was sent to you.",
      ),
    ).toBeTruthy();
  });

  it.each([
    ["", "Gotcha Day"],
    ["Priya", ""],
    ["  ", "  "],
  ])(
    "F-16 AC-013 the paid page degrades safely when the name %j or the service %j is empty",
    (firstName, serviceName) => {
      for (const locale of locales) {
        renderInLocale(
          locale,
          <PayNotice
            kind="paid"
            firstName={firstName}
            serviceName={serviceName}
          />,
        );
        expect(
          screen.getByText(text(locale, "Pay.states.paid.textGeneric")),
        ).toBeTruthy();
        expect(document.body.textContent).not.toMatch(/Hi ,|Hola, :| {2}/);
        cleanup();
      }
    },
  );

  it("F-16 AC-013 the other pages greet nobody and show no deadline", () => {
    for (const kind of ["expired", "not_found", "cancelled"] as const) {
      renderInLocale("en", <PayNotice kind={kind} />);
      expect(document.body.textContent).not.toMatch(/Priya|\d{4}|deadline/);
      cleanup();
    }
  });

  it("F-16 AC-025 the confirming page says no second payment is needed, in Spanish", () => {
    renderInLocale("es", <PayNotice kind="done" />);
    expect(
      screen.getByRole("heading", { name: "Estamos confirmando su pago" }),
    ).toBeTruthy();
    expect(screen.getByText(/No necesita pagar de nuevo/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ir al inicio" })).toBeTruthy();
  });

  it("F-16 AC-039 the not-set-up page shows the studio email, or the text without it", () => {
    renderInLocale("en", <PayNotice kind="not_configured" email="a@b.test" />);
    expect(screen.getByText(/a@b\.test/)).toBeTruthy();
    cleanup();
    renderInLocale("en", <PayNotice kind="not_configured" />);
    expect(
      screen.getByText(text("en", "Pay.states.not_configured.textNoEmail")),
    ).toBeTruthy();
  });

  it("F-16 AC-040 the home link can be focused", () => {
    renderInLocale("en", <PayNotice kind="expired" />);
    const home = screen.getByRole("link", { name: "Go to the home page" });
    home.focus();
    expect(document.activeElement).toBe(home);
  });

  it("F-16 AC-040 the link is at least 44 px high and its focus is visible", () => {
    const css = readFileSync(
      join(
        dirname(fileURLToPath(import.meta.url)),
        "..",
        "components",
        "pay",
        "pay-notice.module.css",
      ),
      "utf8",
    );
    const rule = /\.homeLink\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    const height = Number(/min-height:\s*(\d+)px/.exec(rule)?.[1]);
    expect(height).toBeGreaterThanOrEqual(44);
    expect(css).toMatch(
      /\.homeLink:focus-visible\s*\{[^}]*outline:[^;]*--amber/,
    );
    expect(css).not.toMatch(/#[0-9a-f]{3,6}\b|rgb\(|hsl\(/i);
  });
});
