import { cleanup, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { Prose } from "../components/prose/prose";
import { renderMarkdown } from "../site/markdown";
import { fillValueFields, VALUE_FIELDS } from "../site/value-fields";
import { renderInLocale } from "./intl-helpers";

afterEach(cleanup);

const options = { placeholderTag: "Placeholder" };

function render(markdown: string): string {
  return renderMarkdown(markdown, options);
}

function htmlOf(markdown: string): HTMLElement {
  const root = document.createElement("div");
  root.innerHTML = render(markdown);
  return root;
}

describe("F-06 AC-030 the Markdown renderer", () => {
  it.each([
    ["a heading", "## Booking", "h2", "Booking"],
    ["a smaller heading", "### Deposit", "h3", "Deposit"],
    ["a paragraph", "Calm sessions.", "p", "Calm sessions."],
    ["emphasis", "a *calm* dog", "em", "calm"],
    ["strong emphasis", "a **calm** dog", "strong", "calm"],
    ["a bulleted list", "- treats\n- a toy", "ul > li", "treats"],
    ["a numbered list", "1. book\n2. shoot", "ol > li", "book"],
    ["a link", "[FAQ](/faq#prepare)", "a", "FAQ"],
  ])("F-06 AC-030 renders %s", (_, markdown, selector, text) => {
    expect(htmlOf(markdown).querySelector(selector)?.textContent).toBe(text);
  });

  it("F-06 AC-030 keeps the address of a link", () => {
    expect(
      htmlOf("[FAQ](/faq#prepare)").querySelector("a")?.getAttribute("href"),
    ).toBe("/faq#prepare");
  });

  it("F-06 AC-030 renders a table with its header and cells", () => {
    const root = htmlOf(
      [
        "| Data | Kept for |",
        "| --- | --- |",
        "| Photos | one year |",
        "| Bookings | [[placeholder:period, to be added]] |",
      ].join("\n"),
    );
    expect(
      [...root.querySelectorAll("thead th")].map((cell) => cell.textContent),
    ).toEqual(["Data", "Kept for"]);
    expect(root.querySelectorAll("tbody tr")).toHaveLength(2);
    expect(
      root.querySelector('tbody td [data-mark="placeholder"]')?.textContent,
    ).toBe("Placeholder: period, to be added");
  });

  it("F-06 AC-030 puts a table in its own box that scrolls sideways (screen 12, note 3)", () => {
    const root = htmlOf(
      [
        "Before.",
        "",
        "| Data | Kept for |",
        "| --- | --- |",
        "| Photos | one year |",
      ].join("\n"),
    );
    const table = root.querySelector("table");
    expect(table?.parentElement?.getAttribute("data-scroll")).toBe("table");
    expect(table?.parentElement?.children).toHaveLength(1);
    expect(root.querySelectorAll('[data-scroll="table"]')).toHaveLength(1);
    expect(
      root.querySelector("p")?.closest('[data-scroll="table"]'),
    ).toBeNull();
  });

  it.each([
    ["a script block", "<script>alert(1)</script>"],
    ["an inline script", "Hello <script>alert(1)</script> there"],
    ["an element with a handler", '<img src="x" onerror="alert(1)">'],
  ])("F-06 AC-030 shows %s as text, never as HTML", (_, markdown) => {
    const root = htmlOf(markdown);
    expect(root.querySelector("script, img")).toBeNull();
    expect(root.textContent).toContain("<");
    expect(render(markdown)).toContain("&lt;");
  });

  it("F-06 AC-030 fails on a javascript: link instead of rendering it", () => {
    expect(() => render("[click](javascript:alert(1))")).toThrow("raw bracket");
  });
});

describe("F-06 AC-027 placeholders and blanks", () => {
  it("F-06 AC-027 shows a named placeholder as a labelled placeholder", () => {
    const root = htmlOf("Phone: [[placeholder:phone, to be added]]");
    const chip = root.querySelector('[data-mark="placeholder"]');
    expect(chip?.tagName).toBe("SPAN");
    expect(chip?.textContent).toBe("Placeholder: phone, to be added");
  });

  it("F-06 AC-027 labels a placeholder in the page's language", () => {
    const html = renderMarkdown("[[placeholder:teléfono, se añadirá]]", {
      placeholderTag: "Pendiente",
    });
    expect(html).toContain("Pendiente: teléfono, se añadirá");
  });

  it("F-06 AC-027 shows a signing blank as a blank span", () => {
    const root = htmlOf(
      "I, [[blank:full name]], sign this release for the session of [[blank:date]].",
    );
    expect(
      [...root.querySelectorAll('[data-mark="blank"]')].map(
        (blank) => blank.textContent,
      ),
    ).toEqual(["full name", "date"]);
    expect(root.textContent?.trim()).toBe(
      "I, full name, sign this release for the session of date.",
    );
  });

  it("F-06 AC-027 escapes the label of a placeholder or a blank", () => {
    const root = htmlOf("[[blank:<b>name</b>]] [[placeholder:<i>x</i>]]");
    expect(root.querySelector("b, i")).toBeNull();
  });

  it("F-06 AC-027 leaves no raw [[ … ]] bracket in the output", () => {
    const html = render(
      [
        "## Release",
        "",
        "- Partner: [[blank:partner or shelter name]]",
        "- Phone: [[placeholder:phone, to be added]]",
        "",
        "| a | b |",
        "| - | - |",
        "| [[blank:date]] | [[placeholder:period, to be added]] |",
      ].join("\n"),
    );
    expect(html).not.toMatch(/\[|\]/);
  });

  it.each([
    ["an unknown kind", "[[phone]]", "[[phone]]"],
    ["an unknown mark", "[[note:call the owner]]", "[[note:call the owner]]"],
    ["an empty label", "[[blank: ]]", "[[blank: ]]"],
    ["an unclosed mark", "[[blank:full name", "[[blank:full name"],
  ])("F-06 AC-027 fails on %s, naming it", (_, markdown, named) => {
    expect(() => render(markdown)).toThrow(named);
  });

  it.each([
    ["an owner item in single brackets", "Contact: [phone]."],
    ["a checkbox written as brackets", "[ ] **Partner sharing (optional).**"],
    ["a stray closing bracket", "Up to 7 years]"],
  ])("F-06 AC-027 fails on %s instead of showing it", (_, markdown) => {
    expect(() => render(markdown)).toThrow("raw bracket");
  });

  it("F-06 AC-027 keeps an ordinary link beside a mark", () => {
    const root = htmlOf("[[blank:date]] and [the FAQ](/faq)");
    expect(root.querySelector("a")?.textContent).toBe("the FAQ");
    expect(root.querySelector('[data-mark="blank"]')?.textContent).toBe("date");
  });
});

describe("F-06 AC-030 value fields", () => {
  const values = {
    deposit: "$20",
    deliveryDays: "3",
    email: "info@wildcaninestudios.com",
  };

  it("F-06 AC-030 fills each named value field", () => {
    expect(
      fillValueFields(
        "Pay {{deposit}}; photos in {{ deliveryDays }} days; {{email}}.",
        values,
      ),
    ).toBe("Pay $20; photos in 3 days; info@wildcaninestudios.com.");
  });

  it("F-06 AC-030 knows the value fields of the plan", () => {
    expect(VALUE_FIELDS).toEqual([
      "deposit",
      "extraPhoto",
      "deliveryDays",
      "galleryDays",
      "restoringFee",
      "referralPercent",
      "sessionMinutes",
      "radiusMiles",
      "email",
      "phone",
      "instagram",
    ]);
  });

  it.each([
    ["has no value", "{{galleryDays}} days", {}, 'value field "galleryDays"'],
    [
      "has an empty value",
      "{{deposit}}",
      { deposit: " " },
      'value field "deposit"',
    ],
    ["is unknown", "{{price}}", values, 'unknown value field "price"'],
    ["is empty", "{{}}", values, 'unknown value field ""'],
    ["is not closed", "{{deposit}", values, "not closed"],
  ])(
    "F-06 AC-030 fails naming a value field that %s",
    (_, body, given, message) => {
      expect(() => fillValueFields(body, given, "en/home.md")).toThrow(message);
      expect(() => fillValueFields(body, given, "en/home.md")).toThrow(
        "en/home.md",
      );
    },
  );

  it("F-06 AC-030 leaves a text with no value field as it is", () => {
    expect(fillValueFields("Plain text.", {})).toBe("Plain text.");
  });
});

describe("F-06 AC-030 AC-027 the Prose component", () => {
  it.each([
    ["en", "Placeholder: phone, to be added"],
    ["es", "Pendiente: phone, to be added"],
  ])(
    "F-06 AC-027 renders the Markdown with the %s placeholder tag",
    (locale, chip) => {
      const { container } = renderInLocale(
        locale,
        createElement(Prose, {
          markdown: "## Contact\n\n[[placeholder:phone, to be added]]",
        }),
      );
      expect(
        screen.getByRole("heading", { level: 2, name: "Contact" }),
      ).toBeDefined();
      expect(
        container.querySelector('[data-mark="placeholder"]')?.textContent,
      ).toBe(chip);
    },
  );

  it("F-06 AC-030 shows a script in the Markdown as text", () => {
    const { container } = renderInLocale(
      "en",
      createElement(Prose, { markdown: "<script>alert(1)</script>" }),
    );
    expect(container.querySelector("script")).toBeNull();
    expect(container.textContent).toContain("<script>alert(1)</script>");
  });
});
