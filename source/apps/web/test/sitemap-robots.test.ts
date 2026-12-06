// @vitest-environment node
import { describe, expect, it } from "vitest";
import robots from "../app/robots";
import sitemap from "../app/sitemap";
import { sitePages } from "../site/pages";
import { launchStudio } from "./content-helpers";

const { siteUrl } = launchStudio;
const entries = await sitemap();
const file = await robots();
const urls = entries.map((entry) => entry.url);

function englishAddress(path: string): string {
  return `${siteUrl}${path}`;
}

function spanishAddress(path: string): string {
  return path === "/" ? `${siteUrl}/es` : `${siteUrl}/es${path}`;
}

describe("F-06 sitemap (AC-038)", () => {
  it("F-06 AC-038 lists every public page in both languages, once each", () => {
    const expected = sitePages.flatMap((page) => [
      englishAddress(page.path),
      spanishAddress(page.path),
    ]);
    expect(urls).toHaveLength(sitePages.length * 2);
    expect(new Set(urls)).toEqual(new Set(expected));
  });

  it("F-06 AC-038 gives every address absolutely, on the site's domain", () => {
    for (const url of urls) {
      expect(new URL(url).origin).toBe(siteUrl);
    }
  });

  it("F-06 AC-038 gives each address its other-language alternate", () => {
    for (const page of sitePages) {
      const en = englishAddress(page.path);
      const es = spanishAddress(page.path);
      for (const url of [en, es]) {
        const entry = entries.find((candidate) => candidate.url === url);
        expect(entry?.alternates?.languages).toMatchObject({ en, es });
      }
    }
  });

  it("F-06 AC-038 lists nothing under the API, the admin area or the gallery", () => {
    for (const url of urls) {
      const path = new URL(url).pathname;
      expect(path).not.toMatch(/^(\/es)?\/(api|admin|gallery)(\/|$)/);
    }
  });
});

describe("F-06 robots file (AC-039)", () => {
  const rules = Array.isArray(file.rules) ? file.rules : [file.rules];

  it("F-06 AC-039 allows the public site to every crawler", () => {
    expect(rules).toHaveLength(1);
    expect(rules[0]?.userAgent).toBe("*");
    expect(rules[0]?.allow).toBe("/");
  });

  it("F-06 AC-039 disallows the API, the admin area and the client gallery", () => {
    const disallow = rules[0]?.disallow;
    expect(disallow).toEqual(
      expect.arrayContaining([
        "/api/",
        "/admin",
        "/gallery",
        "/es/admin",
        "/es/gallery",
      ]),
    );
  });

  it("F-06 AC-039 does not disallow any public page", () => {
    const disallow = rules[0]?.disallow ?? [];
    const prefixes = Array.isArray(disallow) ? disallow : [disallow];
    for (const url of urls) {
      const path = new URL(url).pathname;
      for (const prefix of prefixes) {
        expect(path.startsWith(prefix)).toBe(false);
      }
    }
  });

  it("F-06 AC-039 names the sitemap's absolute address", () => {
    expect(file.sitemap).toBe("https://wildcaninestudios.com/sitemap.xml");
  });
});

describe("F-08 the admin area hidden from search engines", () => {
  const rules = Array.isArray(file.rules) ? file.rules : [file.rules];

  it("F-08 AC-012 robots.txt disallows /admin and /api/admin", () => {
    expect(rules[0]?.disallow).toEqual(
      expect.arrayContaining(["/admin", "/api/admin"]),
    );
  });

  it("F-08 AC-012 the sitemap lists no admin URL", () => {
    for (const url of urls) {
      expect(new URL(url).pathname).not.toMatch(/(^|\/)admin(\/|$)/);
    }
  });
});
