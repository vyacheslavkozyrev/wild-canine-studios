import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { featuredPhotos } from "../site/content";
import { photoImageUrl } from "../site/photo-image";
import { homePage, sitePages } from "../site/pages";
import { addressOf, renderInFrame, routeOf } from "./frame-helpers";
import { messageAt, messagesFor } from "./intl-helpers";

// Text alternatives of the images (F-06 AC-040): on every public page, in both
// languages, a photo or a logo has a non-empty description in the page's
// language; an image that only decorates has an empty one and is hidden from
// screen readers.

const navigation = vi.hoisted(() => ({ pathname: "/" }));

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  usePathname: () => navigation.pathname,
  useRouter: () => ({ refresh: () => undefined }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("next-intl/server", async () => ({
  ...(await import("./intl-helpers")).intlServer,
}));

afterEach(cleanup);

const locales = ["en", "es"] as const;
type Locale = (typeof locales)[number];

function valuesOf(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (typeof value === "object" && value !== null) {
    return Object.values(value).flatMap(valuesOf);
  }
  return [];
}

const photos = await featuredPhotos();

/** The descriptions an image may have on a page of a language: the texts of
 * its message file and the photos' descriptions in that language. */
function descriptionsOf(locale: Locale): Set<string> {
  return new Set([
    ...valuesOf(messagesFor(locale)),
    ...photos.map((photo) => photo.description[locale]),
  ]);
}

const descriptions = {
  en: descriptionsOf("en"),
  es: descriptionsOf("es"),
};

const IMAGES = 'img, svg, picture, input[type="image"], [role="img"]';

function isHidden(element: Element): boolean {
  return element.closest('[aria-hidden="true"]') !== null;
}

function nameOf(element: Element): string {
  return (
    element.getAttribute("src") ??
    element.getAttribute("aria-label") ??
    element.outerHTML.slice(0, 60)
  );
}

/** The images under `root` without a text alternative among `allowed` (the
 * texts of the page's language), each named with the problem. */
function imagesWithoutAlternative(
  allowed: ReadonlySet<string>,
  root: Element,
): string[] {
  return [...root.querySelectorAll(IMAGES)].flatMap((image) => {
    // An `svg` inside a described image is part of that image.
    if (image.parentElement?.closest(IMAGES) != null) return [];
    const tag = image.tagName.toLowerCase();
    const description =
      tag === "img" || tag === "input"
        ? image.getAttribute("alt")
        : image.getAttribute("aria-label");
    const hidden = isHidden(image);
    if (description === null) {
      return hidden ? [] : [`${nameOf(image)}: no text alternative`];
    }
    if (description.trim() === "") {
      return hidden
        ? []
        : [`${nameOf(image)}: empty text alternative but not hidden`];
    }
    if (hidden) {
      return [`${nameOf(image)}: described but hidden from screen readers`];
    }
    return allowed.has(description)
      ? []
      : [
          `${nameOf(image)}: "${description}" is not a text of the page's language`,
        ];
  });
}

describe("F-06 AC-040 the image check", () => {
  it.each([
    ['<img src="/a.jpg" alt="A dog">', []],
    ['<img src="/a.jpg" alt="" aria-hidden="true">', []],
    ['<span aria-hidden="true"><img src="/a.jpg"></span>', []],
    ['<svg aria-hidden="true"></svg>', []],
    ['<img src="/a.jpg">', ["/a.jpg: no text alternative"]],
    [
      '<img src="/a.jpg" alt="">',
      ["/a.jpg: empty text alternative but not hidden"],
    ],
    [
      '<img src="/a.jpg" alt="A dog" aria-hidden="true">',
      ["/a.jpg: described but hidden from screen readers"],
    ],
    [
      '<img src="/a.jpg" alt="Un perro">',
      ['/a.jpg: "Un perro" is not a text of the page\'s language'],
    ],
    ['<svg role="img"></svg>', ['<svg role="img"></svg>: no text alternative']],
  ])("F-06 AC-040 %s gives %j", (html, expected) => {
    const root = document.createElement("div");
    root.innerHTML = html;
    expect(imagesWithoutAlternative(new Set(["A dog"]), root)).toEqual(
      expected,
    );
  });

  it("F-06 AC-040 a photo described in English fails on a Spanish page", () => {
    const [photo] = photos;
    if (photo === undefined) throw new Error("no photo");
    const root = document.createElement("div");
    const image = document.createElement("img");
    image.setAttribute("src", photoImageUrl(photo, "web"));
    image.setAttribute("alt", photo.description.en);
    root.append(image);
    expect(imagesWithoutAlternative(descriptions.es, root)).toEqual([
      `${photoImageUrl(photo, "web")}: "${photo.description.en}" is not a text of the page's language`,
    ]);
  });
});

const cases = locales.flatMap((locale) =>
  sitePages.map((page) => [addressOf(page, locale), locale, page] as const),
);

describe("F-06 AC-040 every image of the public pages has a text alternative", () => {
  it.each(cases)(
    "F-06 AC-040 %s (%s), with its frame and open menu",
    async (address, locale, page) => {
      navigation.pathname = address;
      await renderInFrame(locale, await routeOf(page, locale).render());
      expect(document.body.querySelectorAll(IMAGES).length).toBeGreaterThan(0);
      expect(
        imagesWithoutAlternative(descriptions[locale], document.body),
      ).toEqual([]);
      fireEvent.click(
        screen.getByRole("button", {
          name: String(messageAt(locale, "Header.menuOpen")),
        }),
      );
      expect(
        imagesWithoutAlternative(descriptions[locale], document.body),
      ).toEqual([]);
    },
  );

  it.each(locales)(
    "F-06 AC-040 the home page in %s shows every photo with its description in the page's language",
    async (locale) => {
      navigation.pathname = addressOf(homePage, locale);
      await renderInFrame(locale, await routeOf(homePage, locale).render());
      for (const photo of photos) {
        expect(
          screen.getByRole("img", { name: photo.description[locale] }),
        ).toBeDefined();
      }
    },
  );
});
