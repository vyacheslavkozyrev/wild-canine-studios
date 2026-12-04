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

describe("F-05 AC-032 CSS Modules use tokens, not literal colours", () => {
  // CSS named colours (CSS Color 4); `transparent`, `currentColor` and
  // `inherit` are allowed by `.claude/rules/ui-styling.md`.
  const named =
    "aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen".split(
      " ",
    );
  const namedPattern = new RegExp(
    `(^|[\\s,(])(${named.join("|")})($|[\\s,);])`,
  );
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
