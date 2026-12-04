import { cleanup, screen, within } from "@testing-library/react";
import { SERVICE_AREA } from "@wcs/core";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import LocaleLayout from "../app/[locale]/layout";
import { Footer } from "../components/footer/footer";
import { renderInLocale } from "./intl-helpers";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock(
  "next-intl/server",
  async () => (await import("./intl-helpers")).intlServer,
);

afterEach(cleanup);

const policyPaths = [
  "/policies/booking",
  "/policies/rules",
  "/policies/liability",
  "/policies/release",
  "/policies/gallery",
  "/policies/reviews",
  "/policies/terms",
  "/policies/privacy",
];

const texts = {
  en: {
    message: "Calm handling of dogs and fast delivery.",
    headings: ["Where we shoot", "Say hello", "Policies"],
    phone: "Phone:",
    placeholder: "Placeholder: to be added",
    policies: [
      "Booking policies",
      "Session rules and safety",
      "Liability",
      "Photo release",
      "Gallery and download rules",
      "Review policy",
      "Site terms",
      "Privacy policy",
    ],
    prefix: "",
  },
  es: {
    message: "Trato tranquilo para su perro y entrega rápida.",
    headings: ["Dónde trabajamos", "Escríbanos", "Políticas"],
    phone: "Teléfono:",
    placeholder: "Pendiente: se añadirá",
    policies: [
      "Políticas de reserva",
      "Reglas de la sesión y seguridad",
      "Responsabilidad",
      "Autorización de fotos",
      "Reglas de la galería y descargas",
      "Política de reseñas",
      "Términos del sitio",
      "Política de privacidad",
    ],
    prefix: "/es",
  },
} as const;

const locales = ["en", "es"] as const;

function renderFooter(locale: (typeof locales)[number]) {
  return renderInLocale(locale, <Footer />);
}

/** What the locale layout puts inside the provider: header, main and footer. */
async function renderLayout(locale: (typeof locales)[number]) {
  const html: unknown = await LocaleLayout({
    children: <p>Page body</p>,
    params: Promise.resolve({ locale }),
  });
  const provider = childOf(childOf(html));
  return renderInLocale(locale, childrenOf(provider));
}

function childrenOf(element: unknown): ReactNode {
  if (!isValidElement(element)) throw new Error("Not an element");
  return (element as ReactElement<{ children: ReactNode }>).props.children;
}

function childOf(element: unknown): ReactElement {
  const child = childrenOf(element);
  if (!isValidElement(child)) throw new Error("Not a single child");
  return child;
}

describe("F-05 footer", () => {
  describe.each(locales)("in %s", (locale) => {
    const text = texts[locale];

    it("F-05 AC-006 every page renders one footer, after main", async () => {
      await renderLayout(locale);
      const footers = screen.getAllByRole("contentinfo");
      expect(footers).toHaveLength(1);
      const main = screen.getByRole("main");
      expect(
        main.compareDocumentPosition(footers[0] as Node) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it("F-05 AC-006 shows the logo on dark, the message and the column headings", () => {
      renderFooter(locale);
      const footer = screen.getByRole("contentinfo");
      const logo = within(footer).getByRole("img");
      expect(logo.getAttribute("src")).toBe("/brand/logo-on-dark.svg");
      expect(logo.getAttribute("alt")).toBe("Wild Canine Studios");
      expect(within(footer).getByText(text.message)).toBeTruthy();
      expect(
        within(footer)
          .getAllByRole("heading", { level: 2 })
          .map((heading) => heading.textContent),
      ).toEqual(text.headings);
    });

    it("F-05 AC-006 states the service area from core in the page's language", () => {
      renderFooter(locale);
      const area = screen.getByRole("region", { name: text.headings[0] });
      expect(area.textContent).toContain(SERVICE_AREA.statement[locale]);
    });

    it("F-05 AC-006 links the email with mailto and shows Phone and Instagram as labelled placeholders", () => {
      renderFooter(locale);
      const contact = screen.getByRole("region", { name: text.headings[1] });
      const email = within(contact).getByRole("link", {
        name: "info@wildcaninestudios.com",
      });
      expect(email.getAttribute("href")).toBe(
        "mailto:info@wildcaninestudios.com",
      );
      const lines = Array.from(contact.querySelectorAll("p")).map((line) =>
        line.textContent?.replace(/\s+/g, " ").trim(),
      );
      expect(lines).toEqual([
        "info@wildcaninestudios.com",
        `${text.phone} ${text.placeholder}`,
        `Instagram: ${text.placeholder}`,
      ]);
    });

    it("F-05 AC-007 links the eight policy pages in order, in the current language", () => {
      renderFooter(locale);
      const policies = screen.getByRole("navigation", {
        name: text.headings[2],
      });
      const links = within(policies).getAllByRole("link");
      expect(links.map((link) => link.getAttribute("href"))).toEqual(
        policyPaths.map((path) => `${text.prefix}${path}`),
      );
      expect(links.map((link) => link.textContent)).toEqual(text.policies);
    });

    it("F-05 AC-008 shows no phone number, Instagram handle or street address", () => {
      renderFooter(locale);
      const content = screen.getByRole("contentinfo").textContent ?? "";
      expect(content).not.toMatch(/\d{3}[\s.-]*\d{3}[\s.-]*\d{4}/);
      expect(content).not.toMatch(/(^|\s)@\w+/);
      expect(content).not.toMatch(/instagram\.com/i);
      expect(content).not.toMatch(
        /\d+\s+\w+\s+(Street|St\.|Avenue|Ave\.|Road|Rd\.|Drive|Dr\.|Lane|Ln\.|Calle)/i,
      );
      const hrefs = Array.from(
        screen.getByRole("contentinfo").querySelectorAll("a"),
      ).map((link) => link.getAttribute("href") ?? "");
      expect(hrefs.filter((href) => /^(tel:|https?:)/.test(href))).toEqual([]);
    });
  });
});
