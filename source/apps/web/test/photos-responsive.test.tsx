import { cleanup, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it } from "vitest";
import { PhotoList } from "../components/admin/photos/photo-list";
import { UploadArea } from "../components/admin/photos/upload-area";
import type { PhotoListData } from "../components/admin/photos/use-photo-refresh";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";

// The phone layout of the Photos page (F-17 screen 10, AC-036, AC-006).
// jsdom does no layout, so the stylesheet text and the rendered names are checked.

afterEach(cleanup);

const css = readFileSync(
  join(process.cwd(), "components", "admin", "photos", "photos.module.css"),
  "utf8",
);

interface Rule {
  selector: string;
  body: string;
}
// The rules outside any media query: the phone layout (mobile first).
function phoneRules(): Rule[] {
  const rules: Rule[] = [];
  let depth = 0;
  let at = 0;
  let selector = "";
  let start = 0;
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "{") {
      if (depth === 0) {
        selector = text.slice(at, i).trim();
        start = i + 1;
      }
      depth++;
    } else if (c === "}") {
      depth--;
      if (depth === 0) {
        if (!selector.startsWith("@")) {
          rules.push({ selector, body: text.slice(start, i) });
        }
        at = i + 1;
      }
    }
  }
  return rules;
}
const phone = phoneRules();
const bodyOf = (selector: string) =>
  phone
    .filter((r) =>
      r.selector
        .split(",")
        .map((s) => s.trim())
        .includes(selector),
    )
    .map((r) => r.body)
    .join("\n");

describe("F-17 AC-036 the stylesheet on a 360 px phone", () => {
  it("F-17 AC-036 has no fixed width above 360 px outside the 1024 px query", () => {
    const widths = [
      ...phone.flatMap((r) => [
        ...r.body.matchAll(/(?:^|[;\s])(?:min-)?width:\s*(\d+)px/g),
      ]),
    ];
    expect(widths.length).toBeGreaterThan(0);
    for (const m of widths) expect(Number(m[1])).toBeLessThanOrEqual(360);
  });

  it("F-17 AC-036 only uses min-width media queries at 1024 px", () => {
    const queries = [...css.matchAll(/@media\s*([^{]+)\{/g)].map((m) =>
      m[1]?.trim(),
    );
    expect(queries.length).toBeGreaterThan(0);
    for (const q of queries) expect(q).toBe("(min-width: 1024px)");
  });

  it.each([".breadcrumb a", ".link", ".choose", ".retry", ".remove"])(
    "F-17 AC-036 %s is at least 44 px high",
    (selector) => {
      const body = bodyOf(selector);
      expect(body).toMatch(/min-height:\s*44px/);
    },
  );

  it.each([".choose", ".retry", ".remove"])(
    "F-17 AC-036 %s is at least 44 px wide",
    (selector) => {
      expect(bodyOf(selector)).toMatch(/min-width:\s*44px/);
    },
  );

  it.each([".rowName", ".title"])(
    "F-17 AC-036 %s wraps a long name",
    (selector) => {
      expect(bodyOf(selector)).toMatch(/overflow-wrap:\s*anywhere/);
    },
  );

  it("F-17 AC-036 lets the row columns shrink so a long file name wraps", () => {
    expect(bodyOf(".row")).toMatch(
      /grid-template-columns:\s*minmax\(0,\s*1fr\)\s*auto/,
    );
    expect(bodyOf(".photoRow")).toMatch(/72px minmax\(0,\s*1fr\) auto/);
  });

  it("F-17 AC-036 puts the photo state under the size, not beside the name", () => {
    const pill = bodyOf(".photoRow .pill");
    expect(pill).toMatch(/grid-row:\s*auto/);
    expect(pill).toMatch(/grid-column:\s*2/);
  });

  it("F-17 AC-036 keeps the progress bar and badge inside the screen", () => {
    expect(bodyOf(".bar")).toMatch(/max-width:\s*100%/);
    expect(bodyOf(".due")).toMatch(/flex-wrap:\s*wrap/);
    expect(bodyOf(".drop")).toMatch(/flex-wrap:\s*wrap/);
  });

  it("F-17 AC-036 uses no literal colour", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/\b(?:rgba?|hsla?)\(/);
    expect(css).not.toMatch(/:\s*(?:white|black)\b/);
  });
});

const row = (id: string, fileName: string) => ({
  id,
  fileName,
  sizeBytes: 1024,
  state: "failed" as const,
  canRetry: true,
});
const rows = [row("p1", "a-very-long-file-name-from-the-camera-0001.jpg")];
const data: PhotoListData = {
  counts: { total: 21, ready: 0, processing: 0, uploading: 0, failed: 1 },
  rows,
};

describe("F-17 AC-036 AC-006 the accessible names", () => {
  it("F-17 AC-036 names the list controls from admin.en.json", () => {
    const t = adminMessages.Admin.Photos.list;
    const name = rows[0]?.fileName ?? "";
    render(
      <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
        <PhotoList
          bookingId="b1"
          initial={data}
          pageSize={20}
          refreshKey={0}
          onRemove={async () => true}
        />
      </NextIntlClientProvider>,
    );
    expect(
      screen.getByRole("button", {
        name: t.removeLabel.replace("{name}", name),
      }),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", {
        name: t.retryPreviewLabel.replace("{name}", name),
      }),
    ).toBeTruthy();
    expect(screen.getByRole("navigation", { name: t.pages })).toBeTruthy();
    expect(screen.getByRole("button", { name: t.previous })).toBeTruthy();
    expect(screen.getByRole("button", { name: t.next })).toBeTruthy();
    expect(screen.getByRole("region", { name: t.label })).toBeTruthy();
    expect(screen.getByText(name)).toBeTruthy();
  });

  it("F-17 AC-006 names the Choose files button", () => {
    render(
      <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
        <UploadArea bookingId="b1" />
      </NextIntlClientProvider>,
    );
    expect(
      screen.getByRole("button", {
        name: adminMessages.Admin.Photos.upload.choose,
      }),
    ).toBeTruthy();
  });
});
