import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const webDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const prototypeAssets = join(
  webDir,
  "..",
  "..",
  "..",
  "spec",
  "design",
  "features",
  "F-02-brand-identity",
  "prototype",
  "assets",
);

function read(file: string): string {
  return readFileSync(file, "utf8");
}

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

// Compares values the way a browser reads them: case, spacing and a missing
// leading zero (`.08` and `0.08`) do not matter.
function normalise(value: string): string {
  return value
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/(?<!\d)\.(\d)/g, "0.$1")
    .replace(/\s*,\s*/g, ", ")
    .trim();
}

function rootTokens(css: string): Map<string, string> {
  const root = /:root\s*\{([\s\S]*?)\}/.exec(stripComments(css));
  if (root?.[1] === undefined) throw new Error("no :root block");
  const tokens = new Map<string, string>();
  for (const match of root[1].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    const [, name, value] = match;
    if (name !== undefined && value !== undefined) {
      tokens.set(name, normalise(value));
    }
  }
  return tokens;
}

function filesUnder(dir: string, test: (name: string) => boolean): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", ".next", "public"].includes(entry.name)) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...filesUnder(path, test));
    else if (test(entry.name)) found.push(path);
  }
  return found;
}

const require = createRequire(import.meta.url);

function fontStylesheet(packageName: string): string {
  return read(
    join(dirname(require.resolve(`${packageName}/package.json`)), "index.css"),
  );
}

function fontFamilyOf(packageName: string): string {
  const css = fontStylesheet(packageName);
  const family = /font-family:\s*'([^']+)'/.exec(css)?.[1];
  if (family === undefined) throw new Error(`no font-family in ${packageName}`);
  return family;
}

const prototype = rootTokens(read(join(prototypeAssets, "styles.css")));
const tokens = rootTokens(read(join(webDir, "app", "tokens.css")));

function token(name: string): string {
  const value = tokens.get(name);
  if (value === undefined) throw new Error(`missing token ${name}`);
  return value;
}

function channel(hex: string, at: number): number {
  const c = parseInt(hex.slice(at, at + 2), 16) / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  if (!/^#[0-9a-f]{6}$/.test(hex)) throw new Error(`not a colour: ${hex}`);
  return (
    0.2126 * channel(hex, 1) +
    0.7152 * channel(hex, 3) +
    0.0722 * channel(hex, 5)
  );
}

function contrast(foreground: string, background: string): number {
  const [light, dark] = [luminance(foreground), luminance(background)].sort(
    (a, b) => b - a,
  ) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

describe("F-05 AC-032 design tokens", () => {
  it("F-05 AC-032 defines every token of the prototype", () => {
    expect([...tokens.keys()].sort()).toEqual([...prototype.keys()].sort());
  });

  const nonFont = [...prototype.entries()].filter(
    ([name]) => !name.startsWith("--font-"),
  );
  it.each(nonFont)(
    "F-05 AC-032 token %s has the prototype's value %s",
    (name, value) => {
      expect(token(name)).toBe(value);
    },
  );

  it.each([
    ["--font-display", "@fontsource-variable/fraunces"],
    ["--font-body", "@fontsource-variable/nunito"],
  ])(
    "F-05 AC-032 AC-035 %s puts the self-hosted font before the prototype's stack",
    (name, packageName) => {
      const family = normalise(`"${fontFamilyOf(packageName)}"`);
      expect(token(name)).toBe(`${family}, ${prototype.get(name) ?? ""}`);
    },
  );

  it("F-05 AC-032 the font stacks fall back to Georgia and Trebuchet MS", () => {
    expect(token("--font-display")).toContain("georgia");
    expect(token("--font-body")).toContain('"trebuchet ms"');
  });
});

describe("F-05 AC-034 contrast of the frame's colour pairs", () => {
  // Text and background pairs the frame uses (F-05 screens legend).
  const pairs: [string, string, string][] = [
    ["--bark", "--cream", "body text on the page"],
    ["--bark-soft", "--cream", "secondary text on the page"],
    ["--bark", "--sand", "navigation link on hover"],
    ["--rust", "--cream", "brand text on the page"],
    ["--rust", "--sand", "current navigation link"],
    ["--forest", "--cream", "links on the page, the other language"],
    ["--cream", "--bark", "current language, footer text"],
    ["--paper", "--rust", "Book a session button"],
    ["--paper", "--rust-dark", "Book a session button on hover"],
    ["--amber", "--bark", "footer headings and links"],
    ["--amber-light", "--bark", "placeholders on dark"],
    ["--warning", "--warning-tint", "labelled placeholder"],
  ];

  it.each(pairs)("F-05 AC-034 %s on %s (%s) is at least 4.5:1", (fg, bg) => {
    expect(contrast(token(fg), token(bg))).toBeGreaterThanOrEqual(4.5);
  });

  it("F-05 AC-034 the contrast check rejects a weak pair", () => {
    expect(contrast(token("--amber"), token("--cream"))).toBeLessThan(4.5);
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
  });
});

describe("F-05 AC-035 brand fonts served by the site", () => {
  const globals = stripComments(read(join(webDir, "app", "globals.css")));

  it.each(["@fontsource-variable/fraunces", "@fontsource-variable/nunito"])(
    "F-05 AC-035 globals.css imports %s",
    (packageName) => {
      expect(globals).toContain(`@import "${packageName}";`);
    },
  );

  it("F-05 AC-035 the packages are dependencies of the web app", () => {
    const manifest = JSON.parse(read(join(webDir, "package.json"))) as {
      dependencies?: Record<string, string>;
    };
    expect(Object.keys(manifest.dependencies ?? {})).toEqual(
      expect.arrayContaining([
        "@fontsource-variable/fraunces",
        "@fontsource-variable/nunito",
      ]),
    );
  });

  it.each(["@fontsource-variable/fraunces", "@fontsource-variable/nunito"])(
    "F-05 AC-035 %s shows the fallback font while it loads",
    (packageName) => {
      const css = fontStylesheet(packageName);
      expect(css).toContain("font-display: swap");
      expect(css).not.toMatch(/url\(\s*['"]?https?:/);
    },
  );

  it("F-05 AC-035 no stylesheet or source file of the app names a font service", () => {
    const sources = filesUnder(webDir, (name) =>
      /\.(css|tsx?)$/.test(name),
    ).filter((file) => !file.startsWith(join(webDir, "test") + sep));
    expect(sources.length).toBeGreaterThan(0);
    const offenders = sources.filter((file) =>
      /fonts\.googleapis\.com|fonts\.gstatic\.com|use\.typekit\.net|fonts\.bunny\.net|next\/font\/google/.test(
        read(file),
      ),
    );
    expect(offenders.map((file) => relative(webDir, file))).toEqual([]);
  });
});

describe("F-05 AC-033 logo files", () => {
  it.each(["logo.svg", "mark.svg", "logo-on-dark.svg"])(
    "F-05 AC-033 %s is the prototype's file and well-formed SVG",
    (name) => {
      const served = read(join(webDir, "public", "brand", name));
      expect(served).toBe(read(join(prototypeAssets, name)));
      const doc = new DOMParser().parseFromString(served, "image/svg+xml");
      expect(doc.getElementsByTagName("parsererror")).toHaveLength(0);
      expect(doc.documentElement.localName).toBe("svg");
      expect(doc.documentElement.getAttribute("role")).toBe("img");
    },
  );

  it("F-05 AC-033 the well-formedness check rejects a broken SVG", () => {
    const doc = new DOMParser().parseFromString(
      "<svg xmlns='http://www.w3.org/2000/svg'><g></svg>",
      "image/svg+xml",
    );
    expect(doc.getElementsByTagName("parsererror").length).toBeGreaterThan(0);
  });
});

// CSS named colours (CSS Color 4); `transparent`, `currentColor` and
// `inherit` are allowed by `.claude/rules/ui-styling.md`.
const named =
  "aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen".split(
    " ",
  );
const namedPattern = new RegExp(`(^|[\\s,(])(${named.join("|")})($|[\\s,);])`);
const functionPattern = /\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/;
const hexPattern = /#[0-9a-f]{3,8}\b/i;

function literalColours(css: string): string[] {
  const found: string[] = [];
  // Only the innermost `{ … }` blocks hold declarations; selectors and
  // media queries outside them are never read as colours.
  const blocks = [...stripComments(css).matchAll(/\{([^{}]*)\}/g)];
  const declarations = blocks.flatMap(([, body]) => (body ?? "").split(";"));
  for (const declaration of declarations) {
    const match = /^\s*([\w-]+)\s*:\s*(.+)$/s.exec(declaration);
    const [, property, value] = match ?? [];
    if (property === undefined || value === undefined) continue;
    if (property.startsWith("--")) continue;
    const lower = value.toLowerCase();
    if (
      hexPattern.test(lower) ||
      functionPattern.test(lower) ||
      namedPattern.test(lower)
    ) {
      found.push(declaration.trim());
    }
  }
  return found;
}

describe("F-05 AC-032 CSS Modules use tokens, not literal colours", () => {
  it.each([
    ["color: #fff", ["color: #fff"]],
    ["background: rgb(0 0 0)", ["background: rgb(0 0 0)"]],
    ["border: 1px solid white", ["border: 1px solid white"]],
    ["color: hsl(0, 0%, 0%)", ["color: hsl(0, 0%, 0%)"]],
    ["color: var(--rust)", []],
    ["background: transparent", []],
    ["color: currentColor", []],
    ["color: inherit", []],
    ["border: 1px solid var(--line)", []],
  ])("F-05 AC-032 the check reads %s", (css, expected) => {
    expect(literalColours(`.a { ${css}; }`)).toEqual(expected);
  });

  it("F-05 AC-032 the check reads declarations inside media queries, not selectors", () => {
    const css =
      ".tan:hover { color: var(--rust); }\n" +
      "@media (min-width: 1024px) { .a:focus { color: tan; } }";
    expect(literalColours(css)).toEqual(["color: tan"]);
  });

  it("F-05 AC-032 no CSS Module of the web app has a literal colour", () => {
    const modules = filesUnder(webDir, (name) => name.endsWith(".module.css"));
    const offenders = modules.flatMap((file) =>
      literalColours(read(file)).map(
        (declaration) => `${relative(webDir, file)}: ${declaration}`,
      ),
    );
    expect(offenders).toEqual([]);
  });
});

describe("F-06 AC-042 colours of the public pages", () => {
  // The CSS Modules the public pages add (F-06).
  const pageModules = [
    "components/home/home.module.css",
    "components/services/services.module.css",
    "components/text-page/text-page.module.css",
    "components/contact/contact.module.css",
    "components/prose/prose.module.css",
    "components/policy/policy.module.css",
  ];

  // Text and background pairs the pages use (F-06 screens legend): text
  // inherits bark from the page and forest for links (`globals.css`), on the
  // cream page, the white cards and the sand panels.
  const pairs: [string, string, string][] = [
    ["--bark", "--cream", "body text on the page"],
    ["--bark", "--paper", "text on a card, the contact details"],
    ["--bark", "--sand", "text on a panel, a table's header row"],
    ["--bark-soft", "--cream", "intro, answers, version line, signing blanks"],
    ["--bark-soft", "--paper", "card meta, contact labels"],
    ["--rust", "--cream", "eyebrows, a link on hover"],
    ["--rust", "--paper", "prices, a link on a card on hover"],
    ["--rust", "--sand", "step numbers, current policy, policy list label"],
    ["--forest", "--cream", "links on the page"],
    ["--forest", "--paper", "policy links, contact links"],
    ["--forest", "--sand", "links on a panel"],
    ["--paper", "--rust", "primary button"],
    ["--paper", "--rust-dark", "primary button on hover"],
    ["--cream", "--bark", "secondary button on hover, current policy chip"],
    ["--cream", "--forest", "the Where we shoot band"],
    ["--amber-light", "--forest", "the band's eyebrow"],
    ["--bark", "--amber", "the band's button"],
    ["--bark", "--amber-light", "the band's button on hover"],
    ["--warning", "--warning-tint", "placeholders and the draft banner"],
  ];

  it.each(pairs)("F-06 AC-042 %s on %s (%s) is at least 4.5:1", (fg, bg) => {
    expect(contrast(token(fg), token(bg))).toBeGreaterThanOrEqual(4.5);
  });

  /** The colour tokens a module sets for text and for backgrounds. */
  function colourTokens(css: string): { text: string[]; background: string[] } {
    const used = (property: RegExp) => [
      ...new Set(
        [...stripComments(css).matchAll(/([\w-]+)\s*:\s*([^;{}]+);/g)]
          .filter(([, name]) => property.test(name ?? ""))
          .flatMap(([, , value]) =>
            [...(value ?? "").matchAll(/var\((--[\w-]+)\)/g)].flatMap(
              (match) => match[1] ?? [],
            ),
          ),
      ),
    ];
    return {
      text: used(/^color$/),
      background: used(/^background(-color)?$/),
    };
  }

  it("F-06 AC-042 the token check reads text and background colours", () => {
    expect(
      colourTokens(
        ".a { color: var(--rust); background: var(--sand); border: 1px solid var(--line); }",
      ),
    ).toEqual({ text: ["--rust"], background: ["--sand"] });
  });

  /** The text and background pairs a module sets together in one rule, as
   * `fg on bg`. */
  function declaredPairs(css: string): string[] {
    return [...stripComments(css).matchAll(/\{([^{}]*)\}/g)].flatMap(
      ([, body]) => {
        const { text, background } = colourTokens(`{${body ?? ""}}`);
        return text.flatMap((fg) => background.map((bg) => `${fg} on ${bg}`));
      },
    );
  }

  const checkedPairs = new Set(pairs.map(([fg, bg]) => `${fg} on ${bg}`));

  it("F-06 AC-042 the pair check reads the colours a rule sets together", () => {
    expect(
      declaredPairs(
        ".a { color: var(--rust); background: var(--sand); } .b { color: var(--bark); }",
      ),
    ).toEqual(["--rust on --sand"]);
  });

  it.each(pageModules)(
    "F-06 AC-042 every text and background pair %s sets in one rule is a checked pair",
    (module) => {
      const declared = declaredPairs(read(join(webDir, module)));
      expect(declared.filter((pair) => !checkedPairs.has(pair))).toEqual([]);
    },
  );

  it.each(pageModules)(
    "F-06 AC-042 every text and background colour of %s is in a checked pair",
    (module) => {
      const { text, background } = colourTokens(read(join(webDir, module)));
      expect(text.length + background.length).toBeGreaterThan(0);
      const checkedText = new Set(pairs.map(([fg]) => fg));
      const checkedBackground = new Set(pairs.map(([, bg]) => bg));
      expect(text.filter((name) => !checkedText.has(name))).toEqual([]);
      expect(background.filter((name) => !checkedBackground.has(name))).toEqual(
        [],
      );
    },
  );

  it.each(pageModules)(
    "F-06 AC-042 %s uses the design tokens, not literal colours",
    (module) => {
      expect(literalColours(read(join(webDir, module)))).toEqual([]);
    },
  );
});

describe("F-08 AC-021 colours of the admin area", () => {
  const adminModules = [
    "components/admin/frame/admin-frame.module.css",
    "components/admin/sign-in/sign-in.module.css",
    "components/admin/not-configured.module.css",
  ];

  // Text and background pairs of the admin screens (F-08 screens legend):
  // text inherits bark and links forest (`globals.css`), on the cream page,
  // the white top bar, navigation and cards, and the sand boxes.
  const pairs: [string, string, string][] = [
    ["--bark", "--cream", "page text"],
    ["--bark", "--paper", "navigation entries, Sign out, cards"],
    ["--bark", "--sand", "a navigation entry or a button on hover"],
    ["--bark-soft", "--paper", "the Google name, the intro"],
    ["--forest", "--paper", "View site, the links on a card"],
    ["--rust", "--sand", "the Admin tag, the current section"],
    ["--forest", "--forest-tint", "the signed-out message"],
    ["--error", "--error-tint", "the refused and failed messages"],
    ["--paper", "--forest", "the info icon's sign"],
    ["--paper", "--error", "the error icon's sign"],
    ["--paper", "--rust", "the count of reviews waiting"],
  ];

  // The one background that carries no text: the dimmed page behind the
  // phone menu (`.backdrop`), left out of the pair check by its rule alone.
  const withoutText = /\.backdrop \{[^}]*\}/g;

  it.each(pairs)("F-08 AC-021 %s on %s (%s) is at least 4.5:1", (fg, bg) => {
    expect(contrast(token(fg), token(bg))).toBeGreaterThanOrEqual(4.5);
  });

  /** The colour tokens set by `property` declarations of a module. */
  function used(css: string, property: RegExp): string[] {
    return [...stripComments(css).matchAll(/([\w-]+)\s*:\s*([^;{}]+);/g)]
      .filter(([, name]) => property.test(name ?? ""))
      .flatMap(([, , value]) =>
        [...(value ?? "").matchAll(/var\((--[\w-]+)\)/g)].map(
          (match) => match[1] ?? "",
        ),
      );
  }

  it.each(adminModules)(
    "F-08 AC-021 every text and background colour of %s is in a checked pair, with no literal colour",
    (module) => {
      const css = read(join(webDir, module));
      const text = new Set(pairs.map(([fg]) => fg));
      const background = new Set(pairs.map(([, bg]) => bg));
      expect(used(css, /^color$/).filter((name) => !text.has(name))).toEqual(
        [],
      );
      expect(
        used(css.replace(withoutText, ""), /^background(-color)?$/).filter(
          (name) => !background.has(name),
        ),
      ).toEqual([]);
      expect(literalColours(css)).toEqual([]);
    },
  );
});
