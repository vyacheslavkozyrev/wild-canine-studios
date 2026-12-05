import { cleanup, render, screen, within } from "@testing-library/react";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import PolicyPage from "../app/[locale]/policies/[policy]/page";
import { PolicyView } from "../components/policy/policy";
import { formatPolicyDate } from "../components/policy/policy-date";
import { PolicyRow } from "../components/policy/policy-row";
import { loadPolicy, policyVersion } from "../content/policies";
import { renderMarkdown } from "../content/render";
import { policyIds, type PolicyId } from "../site/pages";
import { messageAt, renderInLocale } from "./intl-helpers";

vi.mock(
  "next-intl/server",
  async () => (await import("./intl-helpers")).intlServer,
);

afterEach(cleanup);

const locales = ["en", "es"] as const;
type Locale = (typeof locales)[number];

const texts = {
  en: {
    list: "Policies",
    versionLine: (version: string, date: string) =>
      `Version ${version} · Updated ${date}`,
    date: "December 2, 2026",
    banner: [
      "Draft — under legal review.",
      "This text has not been reviewed by an attorney yet.",
    ],
    placeholder: "Placeholder:",
    prefix: "",
  },
  es: {
    list: "Políticas",
    versionLine: (version: string, date: string) =>
      `Versión ${version} · Actualizada el ${date}`,
    date: "2 de diciembre de 2026",
    banner: [
      "Borrador — en revisión legal.",
      "Este texto aún no ha sido revisado por un abogado.",
    ],
    placeholder: "Pendiente:",
    prefix: "/es",
  },
} as const;

function policyName(locale: Locale, id: PolicyId): string {
  return String(messageAt(locale, `Pages.policies.${id}`));
}

async function renderPolicy(locale: Locale, policy: PolicyId) {
  const page = await PolicyPage({
    params: Promise.resolve({ locale, policy }),
  });
  return renderInLocale(locale, page);
}

function bannerOf(container: HTMLElement): Element | undefined {
  return [...container.querySelectorAll("div")].find(
    (element) =>
      element.textContent === texts.en.banner.join("") ||
      element.textContent === texts.es.banner.join(""),
  );
}

// A sample policy with `status: reviewed` in both languages (screen 13),
// written to its own folder, so the launch files stay drafts.
const sampleRoot = mkdtempSync(join(tmpdir(), "wcs-policy-"));

function writeSample(
  locale: Locale,
  id: PolicyId,
  frontMatter: Record<string, string>,
  body: string,
): void {
  mkdirSync(join(sampleRoot, locale, "policies"), { recursive: true });
  const lines = Object.entries(frontMatter).map(([k, v]) => `${k}: ${v}`);
  writeFileSync(
    join(sampleRoot, locale, "policies", `${id}.md`),
    `---\n${lines.join("\n")}\n---\n\n${body}\n`,
  );
}

// Titles unlike the names in the list, so the heading is seen to come from
// the file's front matter.
const sampleTitles = {
  en: "Booking policies (reviewed sample)",
  es: "Políticas de reserva (muestra revisada)",
} as const;
const reviewed = { version: "v1.0", status: "reviewed", updated: "2027-03-01" };
writeSample(
  "en",
  "booking",
  { title: sampleTitles.en, ...reviewed },
  "**Deposit.** You pay a $20 deposit online.",
);
writeSample(
  "es",
  "booking",
  { title: sampleTitles.es, ...reviewed },
  "**Depósito.** Usted paga un depósito de $20 en línea.",
);
writeSample(
  "en",
  "rules",
  { title: "Session rules and safety", ...reviewed, version: "v1.1" },
  "Stay with your pet.",
);
writeSample(
  "es",
  "rules",
  { title: "Reglas de la sesión y seguridad", ...reviewed },
  "Quédese con su mascota.",
);
writeSample(
  "en",
  "liability",
  {
    title: "Liability",
    version: "v0.1",
    status: "final",
    updated: "2026-12-02",
  },
  "Text.",
);
writeSample(
  "en",
  "terms",
  { title: "Site terms", ...reviewed },
  "Write to {{deposit}}.",
);
writeSample(
  "en",
  "privacy",
  { title: "Privacy policy", ...reviewed },
  "Phone: [phone]",
);

afterAll(() => {
  rmSync(sampleRoot, { recursive: true, force: true });
});

const cases = locales.flatMap((locale) =>
  policyIds.map((id) => [id, locale] as const),
);

describe("F-06 AC-022 the policy pages", () => {
  it.each(cases)(
    "F-06 AC-022 %s in %s shows the file's title, then its version and date, then its text",
    async (id, locale) => {
      const policy = loadPolicy(locale, id);
      const { container } = await renderPolicy(locale, id);
      const heading = screen.getByRole("heading", { level: 1 });
      expect(heading.textContent).toBe(policy.title);
      const version = heading.nextElementSibling;
      expect(version?.textContent).toBe(
        texts[locale].versionLine(
          policy.version,
          formatPolicyDate(policy.updated, locale),
        ),
      );
      const article = container.querySelector("article");
      const rendered = document.createElement("div");
      rendered.innerHTML = renderMarkdown(policy.body, {
        placeholderTag: String(messageAt(locale, "Prose.placeholderTag")),
      });
      expect(article?.lastElementChild?.textContent).toBe(rendered.textContent);
    },
  );

  it.each(locales)(
    "F-06 AC-022 the version line in %s gives the updated date in the page's language",
    async (locale) => {
      await renderPolicy(locale, "release");
      expect(
        screen.getByText(texts[locale].versionLine("v0.1", texts[locale].date)),
      ).toBeTruthy();
    },
  );

  it.each([
    ["2026-12-02", "en", "December 2, 2026"],
    ["2026-12-02", "es", "2 de diciembre de 2026"],
    ["2027-01-01", "en", "January 1, 2027"],
    ["2027-01-01", "es", "1 de enero de 2027"],
    ["2026-12-31", "en", "December 31, 2026"],
  ])(
    "F-06 AC-022 formats %s in %s as %s, the same day in every time zone",
    (updated, locale, shown) => {
      expect(formatPolicyDate(updated, locale)).toBe(shown);
    },
  );
});

describe("F-06 AC-024 the draft banner", () => {
  it.each(cases)(
    "F-06 AC-024 %s in %s is a draft at launch and shows the banner above its text",
    async (id, locale) => {
      const { container } = await renderPolicy(locale, id);
      const banner = bannerOf(container);
      expect(
        [...(banner?.querySelectorAll("p") ?? [])].map((p) => p.textContent),
      ).toEqual(texts[locale].banner);
      const version = screen.getByRole("heading", {
        level: 1,
      }).nextElementSibling;
      expect(version?.nextElementSibling).toBe(banner);
    },
  );

  it.each(locales)(
    "F-06 AC-024 a reviewed policy in %s shows no banner (sample file)",
    (locale) => {
      const policy = loadPolicy(locale, "booking", sampleRoot);
      expect(policy.status).toBe("reviewed");
      const { container } = renderInLocale(
        locale,
        <PolicyView policy={policy} />,
      );
      expect(bannerOf(container)).toBeUndefined();
      expect(container.textContent).not.toContain(texts[locale].banner[0]);
      const heading = screen.getByRole("heading", { level: 1 });
      expect(heading.textContent).toBe(sampleTitles[locale]);
      const version = heading.nextElementSibling;
      expect(version?.textContent).toBe(
        texts[locale].versionLine(
          "v1.0",
          formatPolicyDate("2027-03-01", locale),
        ),
      );
      expect(version?.nextElementSibling?.querySelector("strong")).toBeTruthy();
    },
  );
});

describe("F-06 AC-025 the policy version for signatures", () => {
  it.each(policyIds)(
    "F-06 AC-025 policyVersion(%s) is the version of its files in both languages",
    (id) => {
      const version = policyVersion(id);
      expect(version).toBe(loadPolicy("en", id).version);
      expect(version).toBe(loadPolicy("es", id).version);
    },
  );

  it("F-06 AC-025 returns the version of a reviewed sample file", () => {
    expect(policyVersion("booking", sampleRoot)).toBe("v1.0");
  });

  it("F-06 AC-025 fails naming both files when the languages differ", () => {
    expect(() => policyVersion("rules", sampleRoot)).toThrow(
      "en/policies/rules.md is version v1.1 but es/policies/rules.md is v1.0",
    );
  });

  it("F-06 AC-025 fails naming the file and the field of a bad front matter", () => {
    expect(() => loadPolicy("en", "liability", sampleRoot)).toThrow(
      'en/policies/liability.md: front matter field "status" is invalid_status',
    );
  });

  it("F-06 AC-025 fails on a value field other than the studio email (policy numbers are literal)", () => {
    expect(() => loadPolicy("en", "terms", sampleRoot)).toThrow(
      'en/policies/terms.md: value field "deposit" has no value',
    );
  });
});

describe("F-06 AC-026 the policy list", () => {
  it.each(cases)(
    "F-06 AC-026 %s in %s lists the eight policies in order, the current one marked and not a link",
    async (current, locale) => {
      await renderPolicy(locale, current);
      const nav = screen.getByRole("navigation", { name: texts[locale].list });
      const items = within(nav).getAllByRole("listitem");
      expect(items.map((item) => item.textContent)).toEqual(
        policyIds.map((id) => policyName(locale, id)),
      );
      policyIds.forEach((id, index) => {
        const item = items[index];
        const link = item?.querySelector("a");
        if (id === current) {
          expect(link).toBeNull();
          expect(
            item?.querySelector('[aria-current="page"]')?.textContent,
          ).toBe(policyName(locale, id));
        } else {
          expect(link?.getAttribute("href")).toBe(
            `${texts[locale].prefix}/policies/${id}`,
          );
          expect(link?.hasAttribute("aria-current")).toBe(false);
        }
      });
      expect(nav.querySelectorAll('[aria-current="page"]')).toHaveLength(1);
    },
  );

  it("F-06 AC-026 on a phone the row is scrolled so the current policy is fully in view", () => {
    const { container } = render(
      <PolicyRow className="row">
        <li>
          <span>Booking policies</span>
        </li>
        <li>
          <span aria-current="page">Privacy policy</span>
        </li>
      </PolicyRow>,
    );
    // jsdom lays nothing out, so the first render saw only empty boxes.
    const row = container.querySelector("ul");
    expect(row?.scrollLeft).toBe(0);
    cleanup();

    const rects = vi
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: HTMLElement) {
        const right = this.tagName === "UL" ? 390 : 560;
        return { right } as DOMRect;
      });
    const styles = vi
      .spyOn(window, "getComputedStyle")
      .mockReturnValue({ paddingRight: "18px" } as CSSStyleDeclaration);
    try {
      const again = render(
        <PolicyRow className="row">
          <li>
            <span aria-current="page">Privacy policy</span>
          </li>
        </PolicyRow>,
      );
      expect(again.container.querySelector("ul")?.scrollLeft).toBe(188);
    } finally {
      rects.mockRestore();
      styles.mockRestore();
    }
  });
});

describe("F-06 AC-027 placeholders and blanks on the policy pages", () => {
  it.each(cases)(
    "F-06 AC-027 %s in %s shows no bracket from its file",
    async (id, locale) => {
      const { container } = await renderPolicy(locale, id);
      expect(container.querySelector("article")?.textContent).not.toMatch(
        /[[\]]/,
      );
    },
  );

  it.each(locales)(
    "F-06 AC-027 the photo release in %s shows its signing blanks as blanks",
    async (locale) => {
      const { container } = await renderPolicy(locale, "release");
      expect(
        container.querySelectorAll('article [data-mark="blank"]').length,
      ).toBeGreaterThan(0);
    },
  );

  it.each(locales)(
    "F-06 AC-027 the privacy policy in %s shows the owner's items as labelled placeholders",
    async (locale) => {
      const { container } = await renderPolicy(locale, "privacy");
      const chips = [
        ...container.querySelectorAll('article [data-mark="placeholder"]'),
      ];
      expect(chips.length).toBeGreaterThan(0);
      for (const chip of chips) {
        expect(chip.textContent?.startsWith(texts[locale].placeholder)).toBe(
          true,
        );
      }
    },
  );

  it("F-06 AC-027 a raw bracket fails the build naming the policy file", () => {
    const policy = loadPolicy("en", "privacy", sampleRoot);
    expect(() => renderInLocale("en", <PolicyView policy={policy} />)).toThrow(
      /^en\/policies\/privacy\.md: a raw bracket is left near/,
    );
  });

  it("F-06 AC-027 an unknown mark fails naming the file", () => {
    expect(() =>
      renderMarkdown("Phone: [[phone]]", {
        placeholderTag: "Placeholder",
        file: "en/policies/terms.md",
      }),
    ).toThrow(
      'en/policies/terms.md: "[[phone]]" is not a placeholder or a blank',
    );
  });
});
