import { cleanup, render, screen, within } from "@testing-library/react";
import type { PolicyDraftInput } from "@wcs/core";
import {
  createContentChanges,
  createMemoryPolicyVersionRepository,
  type Repositories,
} from "@wcs/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import PolicyPage from "../app/[locale]/policies/[policy]/page";
import { PolicyView } from "../components/policy/policy";
import { formatPolicyDate } from "../components/policy/policy-date";
import { PolicyRow } from "../components/policy/policy-row";
import { loadPolicyText } from "../components/policy/policy-text";
import { renderMarkdown } from "../site/markdown";
import {
  publishedPolicyVersion,
  setContentRepositories,
} from "../site/content";
import { policyIds, type PolicyId } from "../site/pages";
import { launchStudio, setLaunchContent } from "./content-helpers";
import { messageAt, renderInLocale } from "./intl-helpers";

vi.mock(
  "next-intl/server",
  async () => (await import("./intl-helpers")).intlServer,
);

afterEach(async () => {
  cleanup();
  await setLaunchContent();
});

const locales = ["en", "es"] as const;
type Locale = (typeof locales)[number];

const texts = {
  en: {
    list: "Policies",
    versionLine: (version: string, date: string) =>
      `Version ${version} · Updated ${date}`,
    date: "December 2, 2026",
    reviewedDate: "March 1, 2027",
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
    reviewedDate: "1 de marzo de 2027",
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

// A reviewed version of the booking policy (screen 13), with titles unlike
// the names in the list, so the heading is seen to come from the version.
const sampleTitles = {
  en: "Booking policies (reviewed sample)",
  es: "Políticas de reserva (muestra revisada)",
} as const;
const reviewed: PolicyDraftInput = {
  policyId: "booking",
  version: "v1.0",
  legalReview: "reviewed",
  title: sampleTitles,
  body: {
    en: "**Deposit.** You pay a $20 deposit online. Write to {{email}}.",
    es: "**Depósito.** Usted paga un depósito de $20 en línea. Escriba a {{email}}.",
  },
};
const newerDraft: PolicyDraftInput = {
  ...reviewed,
  version: "v1.1",
  legalReview: "pending",
  title: { en: "Unpublished draft title", es: "Título de borrador" },
  body: { en: "Unpublished draft text.", es: "Texto de borrador." },
};
// Published late on 1 March (UTC): the page shows that day everywhere.
const publishedAt = "2027-03-01T23:30:00.000Z";
const otherEmail = "hello@example.test";

/** The launch content with the reviewed booking version published (the
 * launch one retired), a newer draft and another studio email. */
async function setReviewedBooking(): Promise<Repositories> {
  const repositories = await setLaunchContent();
  await repositories.studioSettings.put({ ...launchStudio, email: otherEmail });
  const changes = createContentChanges(repositories, () => undefined);
  const steps = [
    await changes.createPolicyDraft(reviewed, publishedAt),
    await changes.publishPolicy("booking", "v1.0", "reviewed", publishedAt),
    await changes.createPolicyDraft(newerDraft, publishedAt),
  ];
  expect(steps.map((step) => step.ok)).toEqual([true, true, true]);
  return repositories;
}

async function launchPolicy(locale: Locale, id: PolicyId) {
  const version = await publishedPolicyVersion(id);
  const policy = await loadPolicyText(locale, id);
  if (version === null || policy === null) {
    throw new Error(`the launch content has no published "${id}"`);
  }
  return { version, policy };
}

const cases = locales.flatMap((locale) =>
  policyIds.map((id) => [id, locale] as const),
);

describe("F-06 AC-022 the policy pages", () => {
  it.each(cases)(
    "F-06 AC-022 F-07 AC-016 %s in %s shows the published version's title, then its version and updatedAt date, then its text",
    async (id, locale) => {
      const { version: published, policy } = await launchPolicy(locale, id);
      const { container } = await renderPolicy(locale, id);
      const heading = screen.getByRole("heading", { level: 1 });
      expect(heading.textContent).toBe(published.title[locale]);
      const version = heading.nextElementSibling;
      expect(version?.textContent).toBe(
        texts[locale].versionLine(
          published.version,
          formatPolicyDate(published.updatedAt, locale),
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
    ["2026-12-31T23:59:59.999Z", "en", "December 31, 2026"],
  ])(
    "F-06 AC-022 formats %s in %s as %s, the same day in every time zone",
    (updated, locale, shown) => {
      expect(formatPolicyDate(updated, locale)).toBe(shown);
    },
  );
});

describe("F-06 AC-024 the draft banner", () => {
  it.each(cases)(
    "F-06 AC-024 F-07 AC-016 %s in %s is reviewed at launch and shows no banner",
    async (id, locale) => {
      const { container } = await renderPolicy(locale, id);
      expect(bannerOf(container)).toBeUndefined();
      expect(container.textContent).not.toContain(texts[locale].banner[0]);
    },
  );

  it.each(locales)(
    "F-06 AC-024 F-07 AC-016 a version pending legal review in %s shows the banner above its text",
    async (locale) => {
      const repositories = await setLaunchContent();
      const changes = createContentChanges(repositories, () => undefined);
      const steps = [
        await changes.createPolicyDraft(reviewed, publishedAt),
        await changes.publishPolicy("booking", "v1.0", "pending", publishedAt),
      ];
      expect(steps.map((step) => step.ok)).toEqual([true, true]);
      const { container } = await renderPolicy(locale, "booking");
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
    "F-07 AC-016 a reviewed version in %s shows no banner, and a newer draft is never shown",
    async (locale) => {
      await setReviewedBooking();
      const { container } = await renderPolicy(locale, "booking");
      expect(bannerOf(container)).toBeUndefined();
      expect(container.textContent).not.toContain(texts[locale].banner[0]);
      const heading = screen.getByRole("heading", { level: 1 });
      expect(heading.textContent).toBe(sampleTitles[locale]);
      const version = heading.nextElementSibling;
      expect(version?.textContent).toBe(
        texts[locale].versionLine("v1.0", texts[locale].reviewedDate),
      );
      const body = version?.nextElementSibling;
      expect(body?.querySelector("strong")).toBeTruthy();
      expect(body?.textContent).toContain(otherEmail);
      expect(body?.textContent).not.toContain(launchStudio.email);
      expect(container.textContent).not.toContain(newerDraft.title[locale]);
      expect(container.textContent).not.toContain(newerDraft.body[locale]);
    },
  );
});

describe("F-07 AC-016 a policy with no published version", () => {
  it.each(locales)("F-07 AC-016 answers 404 in %s", async (locale) => {
    const repositories = await setLaunchContent();
    const policyVersions = createMemoryPolicyVersionRepository();
    const draft = await policyVersions.createDraft(
      { ...newerDraft, policyId: "terms" },
      publishedAt,
    );
    expect(draft.ok).toBe(true);
    setContentRepositories({ ...repositories, policyVersions });
    await expect(renderPolicy(locale, "terms")).rejects.toMatchObject({
      digest: "NEXT_HTTP_ERROR_FALLBACK;404",
    });
  });
});

describe("F-06 AC-025 a policy text's value fields", () => {
  it("F-06 AC-025 fails on a value field other than the studio email (policy numbers are literal)", async () => {
    const repositories = await setLaunchContent();
    const changes = createContentChanges(repositories, () => undefined);
    const steps = [
      await changes.createPolicyDraft(
        {
          ...reviewed,
          policyId: "terms",
          body: { en: "Write to {{deposit}}.", es: "Escriba a {{deposit}}." },
        },
        publishedAt,
      ),
      await changes.publishPolicy("terms", "v1.0", "reviewed", publishedAt),
    ];
    expect(steps.map((step) => step.ok)).toEqual([true, true]);
    await expect(loadPolicyText("en", "terms")).rejects.toThrow(
      'en/policies/terms.md: value field "deposit" has no value',
    );
  });
});

describe("F-06 AC-025 a policy text's studio phone and Instagram fields", () => {
  const body = {
    en: "Call {{phone}}; credit {{instagram}}.",
    es: "Llame al {{phone}}; mencione a {{instagram}}.",
  };

  async function publishWithFields(studio?: typeof launchStudio) {
    const repositories = await setLaunchContent();
    if (studio !== undefined) await repositories.studioSettings.put(studio);
    const changes = createContentChanges(repositories, () => undefined);
    const steps = [
      await changes.createPolicyDraft(
        { ...reviewed, policyId: "terms", body },
        publishedAt,
      ),
      await changes.publishPolicy("terms", "v1.0", "reviewed", publishedAt),
    ];
    expect(steps.map((step) => step.ok)).toEqual([true, true]);
  }

  it("F-06 AC-025 fills the phone and the Instagram handle from the studio settings", async () => {
    await publishWithFields({
      ...launchStudio,
      phone: "+1 847 555 0100",
      instagramHandle: "wildcanine",
    });
    expect((await loadPolicyText("en", "terms"))?.body).toBe(
      "Call +1 847 555 0100; credit @wildcanine.",
    );
  });

  it.each([
    [
      "en",
      "Call [[placeholder:phone]]; credit [[placeholder:Instagram handle]].",
    ],
    [
      "es",
      "Llame al [[placeholder:teléfono]]; mencione a [[placeholder:usuario de Instagram]].",
    ],
  ] as const)(
    "F-06 AC-025 shows the placeholder marks (%s) while the settings have no phone or handle",
    async (locale, expected) => {
      await publishWithFields();
      expect((await loadPolicyText(locale, "terms"))?.body).toBe(expected);
    },
  );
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

  it("F-06 AC-027 a raw bracket fails the page naming the policy's seed file", async () => {
    const { policy } = await launchPolicy("en", "privacy");
    const broken = { ...policy, body: "Phone: [phone]" };
    expect(() => renderInLocale("en", <PolicyView policy={broken} />)).toThrow(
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
