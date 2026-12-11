import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

function read(...path: string[]): string {
  return readFileSync(join(repo, ...path), "utf8");
}

const claude = read("CLAUDE.md");
const architecture = read("spec", "documents", "architecture.md");
const policies = read("spec", "documents", "policies.md");
const features = read("spec", "documents", "features.md");
const envExample = read("source", "apps", "web", ".env.example");
const runbook = read("infra", "README.md");

const oldContentDir = "source/apps/web/content";
const seedDir = "source/packages/server/seed/content";

/** The text of a `## ` section, up to the next `## ` heading. */
function section(text: string, heading: string): string {
  const start = text.indexOf(`\n## ${heading}\n`);
  if (start === -1) return "";
  const end = text.indexOf("\n## ", start + 1);
  return text.slice(start, end === -1 ? undefined : end);
}

/** The statements a text does not contain. */
function missingStatements(text: string, statements: readonly string[]) {
  return statements.filter((statement) => !text.includes(statement));
}

/** The emulator's start command, as `.env.example` gives it. */
function dockerRunLine(text: string): string {
  const match = /docker run [^\n]+/.exec(text);
  return match?.[0].trim() ?? "";
}

/** A filled key, a connection string's key or a base64 account key. */
function keyLeaks(text: string): string[] {
  return [/COSMOS_KEY=[^\s`]/, /AccountKey=/, /[A-Za-z0-9+/]{86}==/]
    .map((pattern) => pattern.exec(text)?.[0])
    .filter((match): match is string => match !== undefined);
}

const setupStatements = [
  dockerRunLine(envExample),
  "source/apps/web/.env.example",
  "source/apps/web/.env.local",
  "COSMOS_ENDPOINT=http://localhost:8081",
  "COSMOS_DATABASE=wcs",
  "COSMOS_KEY",
  "npm run seed -w @wcs/server",
  "npm run test:cosmos -w @wcs/server",
];

describe("F-07 AC-031 the documents follow the content into the database", () => {
  it("F-07 AC-031 .env.example gives the emulator's docker run line", () => {
    expect(dockerRunLine(envExample)).toMatch(
      /^docker run .*azure-cosmos-emulator:vnext/,
    );
  });

  it("F-07 AC-031 CLAUDE.md no longer names the web app's content folder", () => {
    expect(claude).not.toContain(oldContentDir);
    expect(claude).toContain(seedDir);
  });

  it("F-07 AC-031 CLAUDE.md Setup gives the emulator, .env.local and the seed command", () => {
    const setup = section(claude, "Setup");
    expect(setup).not.toBe("");
    expect(missingStatements(setup, setupStatements)).toEqual([]);
  });

  it.each([
    ["CLAUDE.md", claude],
    ["architecture.md", architecture],
    ["policies.md", policies],
    ["features.md", features],
    ["infra/README.md", runbook],
    [".env.example", envExample],
  ])(
    "F-07 AC-031 %s fills no key: the value goes only in .env.local",
    (_name, text) => {
      expect(keyLeaks(text)).toEqual([]);
    },
  );

  it("F-07 AC-031 .env.example leaves every variable empty", () => {
    const assignments = envExample
      .split("\n")
      .filter((line) => /^[A-Z_]+=/.test(line));
    expect(assignments.length).toBeGreaterThan(0);
    expect(assignments.filter((line) => !/^[A-Z_]+=$/.test(line))).toEqual([]);
  });

  it("F-07 AC-031 architecture.md §5 names the emulator, the in-memory tests and the SDK packages", () => {
    const row = architecture
      .split("\n")
      .find((line) => line.startsWith("| Database client |"));
    expect(row).toBeDefined();
    expect(
      missingStatements(row ?? "", [
        "Cosmos DB emulator",
        "in-memory repositories",
        "`@azure/cosmos`",
        "`@azure/identity`",
      ]),
    ).toEqual([]);
    expect(architecture).not.toContain("the emulator is not needed");
  });

  it("F-07 AC-031 architecture.md names the old content folder only in the replaced decision 29", () => {
    const lines = architecture
      .split("\n")
      .filter((line) => line.includes(oldContentDir));
    for (const line of lines) expect(line).toMatch(/^29\. /);
  });

  it("F-07 AC-031 policies.md points to the policy versions in the database", () => {
    expect(policies).toContain("The texts are policy versions in the database");
    expect(policies).toContain(`\`${seedDir}/en/policies/<id>.md\``);
    expect(policies).not.toContain(oldContentDir);
  });

  it("F-07 AC-031 features.md points to the seed data, not the web app's content folder", () => {
    expect(features).not.toContain(oldContentDir);
    const entry = features.slice(
      features.indexOf("### F-07"),
      features.indexOf("### F-08"),
    );
    expect(entry).toContain(`\`${seedDir}/{en,es}/\``);
  });
});

describe("F-07 AC-031 the document checks catch faults", () => {
  it("F-07 AC-031 names a Setup statement that is missing", () => {
    const setup = section(
      "# T\n\n## Setup\n\nnpm run seed -w @wcs/server\n\n## Next\n\ndocker run x\n",
      "Setup",
    );
    expect(missingStatements(setup, ["npm run seed -w @wcs/server"])).toEqual(
      [],
    );
    expect(missingStatements(setup, ["docker run x"])).toEqual([
      "docker run x",
    ]);
  });

  it("F-07 AC-031 finds no section when the heading is missing", () => {
    expect(section("# T\n\n## Other\n\ntext\n", "Setup")).toBe("");
  });

  it("F-07 AC-031 names a filled key, a connection string and an account key", () => {
    const accountKey = `${"A".repeat(86)}==`;
    expect(keyLeaks("COSMOS_KEY=secret")).toEqual(["COSMOS_KEY=s"]);
    expect(keyLeaks("Endpoint=x;AccountKey=y")).toEqual(["AccountKey="]);
    expect(keyLeaks(`key ${accountKey}`)).toEqual([accountKey]);
    expect(keyLeaks("`COSMOS_KEY=` blanks the key\nCOSMOS_KEY=\n")).toEqual([]);
  });

  it("F-07 AC-031 finds no docker run line in a text without one", () => {
    expect(dockerRunLine("COSMOS_KEY=\n")).toBe("");
  });
});

const stylingRules = read(".claude", "rules", "ui-styling.md");

/** The table row of a document that starts with `| <name> |`. */
function row(text: string, name: string): string {
  return text.split("\n").find((line) => line.startsWith(`| ${name} |`)) ?? "";
}

/** A numbered decision of `architecture.md` §6, by its number. */
function decision(text: string, number: number): string {
  return (
    text.split("\n").find((line) => line.startsWith(`${number}. **`)) ?? ""
  );
}

const signInVariables = [
  "ADMIN_EMAIL",
  "AUTH_SECRET",
  "AUTH_GOOGLE_ID",
  "AUTH_GOOGLE_SECRET",
  "AUTH_URL",
];

describe("F-08 AC-049 the documents record the admin sign-in decisions", () => {
  it("F-08 AC-049 architecture.md §5 decides Auth.js with Google and the ADMIN_EMAIL allow-list", () => {
    const technology = section(architecture, "5. Technology");
    const signIn = row(technology, "Admin sign-in");
    expect(signIn).not.toBe("");
    expect(
      missingStatements(signIn, [
        "Auth.js",
        "`next-auth` v4",
        "Google provider",
        "`ADMIN_EMAIL`",
        "30 days",
        "Container Apps built-in authentication is not used",
        "`source/apps/web/messages/admin.en.json`",
      ]),
    ).toEqual([]);
    expect(signIn).not.toContain("proposal");
  });

  it("F-08 AC-049 architecture.md §4 names the OAuth client and the verified-email check", () => {
    const google = row(
      section(architecture, "4. External services"),
      "**Google sign-in**",
    );
    expect(
      missingStatements(google, [
        "OAuth client",
        "Google Cloud Console",
        '"External" in "Testing"',
        "test user",
        "verified",
        "`ADMIN_EMAIL`",
      ]),
    ).toEqual([]);
  });

  it("F-08 AC-049 architecture.md §6 has decision 31 for F-08 D1–D3 and D8", () => {
    const entry = decision(section(architecture, "6. Decisions"), 31);
    expect(
      missingStatements(entry, [
        "D1:",
        "D2:",
        "D3:",
        "D8:",
        "`ADMIN_EMAIL`",
        "nine sections",
        "`/admin`",
        "English only",
        "`source/apps/web/messages/admin.en.json`",
        "30 days",
        "F-08",
      ]),
    ).toEqual([]);
  });

  it("F-08 AC-049 ui-styling.md Texts puts the admin labels in admin.en.json, English only", () => {
    const texts = section(stylingRules, "Texts");
    expect(
      missingStatements(texts, [
        "`source/apps/web/messages/admin.en.json`",
        "English only",
        "`en.json` and `es.json` (the public site's message files) have the same keys",
      ]),
    ).toEqual([]);
  });

  it("F-08 AC-049 CLAUDE.md Setup names the sign-in variables of .env.local and the runbook step", () => {
    const setup = section(claude, "Setup");
    expect(
      missingStatements(setup, [
        ...signInVariables.map((name) => `\`${name}\``),
        "`.env.local`",
        '"Admin sign-in"',
        "`infra/README.md`",
      ]),
    ).toEqual([]);
  });

  it.each([
    ["CLAUDE.md", claude],
    ["architecture.md", architecture],
    ["ui-styling.md", stylingRules],
  ])("F-08 AC-049 %s fills no sign-in variable", (_name, text) => {
    const filled = signInVariables.filter((name) =>
      new RegExp(`${name}=[^\\s\`]`).test(text),
    );
    expect(filled).toEqual([]);
  });
});

describe("F-08 AC-049 the decision checks catch faults", () => {
  it("F-08 AC-049 finds no row or decision that is missing", () => {
    expect(row("| A | b |\n", "Admin sign-in")).toBe("");
    expect(decision("30. **x**\n", 31)).toBe("");
    expect(decision("31. **x** D1:\n", 31)).toBe("31. **x** D1:");
  });

  it("F-08 AC-049 still reads a proposal row as undecided", () => {
    const signIn = row(
      "| Admin sign-in | Auth.js _(proposal)_ |\n",
      "Admin sign-in",
    );
    expect(signIn).toContain("proposal");
    expect(missingStatements(signIn, ["`ADMIN_EMAIL`"])).toEqual([
      "`ADMIN_EMAIL`",
    ]);
  });
});

const bookingTermsFields = [
  "service id",
  "names",
  "length",
  "photo count",
  "price",
  "deposit",
  "extra photo price",
  "referral discount percent",
  "delivery days",
];

describe("F-11 AC-001 AC-002 the documents record the booking terms before code depends on them", () => {
  const domain = section(architecture, "3. Domain model");

  it("F-11 AC-002 architecture.md §3 gives Booking its terms", () => {
    const booking = row(domain, "`Booking`");
    const terms =
      /terms \(the service and prices in force at request time: ([^;)]+);/.exec(
        booking,
      )?.[1] ?? "";
    expect(terms.split(", ")).toEqual(bookingTermsFields);
    expect(booking).toContain("never sent by the client");
  });

  it("F-11 AC-001 architecture.md §3 computes the order totals from the booking's terms", () => {
    expect(row(domain, "`Order`")).toContain(
      "computed from the booking's terms, never from the live catalog",
    );
    expect(domain).toContain(
      "Totals are computed only in `core`, never in browser code, from the booking's terms",
    );
  });

  it("F-11 AC-001 architecture.md §6 has decision 32 for F-11 D1–D7", () => {
    const entry = decision(section(architecture, "6. Decisions"), 32);
    expect(
      missingStatements(entry, [
        "D1:",
        "D2:",
        "D3:",
        "D4:",
        "D5:",
        "D6:",
        "D7:",
        "`bookingTerms(service, settings)`",
        "never from the live catalog",
        "add, never delete",
        "at least $1.00",
        "at or above the deposit",
        "no active service",
        '"Move up" and "Move down"',
        "`/admin/services`",
        "`/admin/services/<id>`",
        "`/admin/services/new`",
        "F-11",
      ]),
    ).toEqual([]);
  });
});

describe("F-12 AC-002 the documents record the holiday date decisions before code depends on them", () => {
  it("F-12 AC-002 architecture.md §3 stores HolidayDate in the holidays container", () => {
    const holiday = row(
      section(architecture, "3. Domain model"),
      "`HolidayDate`",
    );
    expect(
      missingStatements(holiday, [
        "published",
        "`holidays` container, partition `/type`",
        '`type: "holidayDate"`',
        "`updatedAt`",
        "F-14",
      ]),
    ).toEqual([]);
  });

  it("F-12 AC-002 architecture.md §6 has decision 34 for F-12 D1–D6", () => {
    const entry = decision(section(architecture, "6. Decisions"), 34);
    expect(
      missingStatements(entry, [
        "D1:",
        "D2:",
        "D3:",
        "D4:",
        "D5:",
        "D6:",
        "cannot be deleted or unpublished",
        "every published date not yet past",
        "(per-window lock, `schedule_locked`)",
        "`DEFAULT_SLOT_MINUTES` is retired",
        "drafts",
        "`buildHolidayDate`",
        "`/admin/holidays/<id>`",
        "`/admin/holidays/new`",
        "`holidays`",
        "F-12",
      ]),
    ).toEqual([]);
  });
});

describe("F-33 AC-015 the documents record the container split before code depends on it", () => {
  it("F-33 AC-015 architecture.md §3 names the container of each entity", () => {
    const domain = section(architecture, "3. Domain model");
    const expected: [string, string][] = [
      ["`Service`", "`services` container"],
      ["`PricingSettings`", "`settings` container"],
      ["`StudioSettings`", "`settings` container"],
      ["`Referrer`", "`referrers` container"],
      ["`ReferralShare`", "`referrers`"],
      ["`Payout`", "`referrers`"],
      ["`HolidayDate`", "`holidays` container"],
      ["`Booking`", "`bookings` container"],
    ];
    for (const [entity, container] of expected) {
      expect(missingStatements(row(domain, entity), [container])).toEqual([]);
    }
    expect(domain).not.toContain("`catalog`");
  });

  it("F-33 AC-015 architecture.md §4 Database lists the seven containers", () => {
    expect(
      missingStatements(
        row(section(architecture, "4. External services"), "**Database**"),
        [
          "seven containers",
          "`content`",
          "`portfolio`",
          "`services`",
          "`bookings`",
          "`referrers`",
          "`settings`",
          "`holidays`",
        ],
      ),
    ).toEqual([]);
  });

  it("F-33 AC-015 architecture.md §6 has decision 40 for F-33 D1–D7 replacing F-07 D7", () => {
    const entry = decision(section(architecture, "6. Decisions"), 40);
    expect(
      missingStatements(entry, [
        "D1:",
        "D2:",
        "D3:",
        "D4:",
        "D5:",
        "D6:",
        "D7:",
        "F-33",
        "replaces decision 30 D7",
      ]),
    ).toEqual([]);
  });
});

describe("F-33 AC-016 the runbook and the setup name the seven containers", () => {
  const seven = [
    "`content`",
    "`portfolio`",
    "`services`",
    "`bookings`",
    "`referrers`",
    "`settings`",
    "`holidays`",
  ];

  it("F-33 AC-016 infra/README.md names the seven containers and the removal of the old catalog container", () => {
    expect(
      missingStatements(runbook, [
        ...seven,
        "the seven containers",
        "`catalog`",
        "http://localhost:1234",
        "npm run seed -w @wcs/server",
      ]),
    ).toEqual([]);
    expect(runbook).not.toContain("`content`, `catalog` and `portfolio`");
  });

  it("F-33 AC-016 CLAUDE.md names the seven containers and the removal of the old catalog container", () => {
    expect(
      missingStatements(claude, [
        ...seven,
        "seven containers",
        "`catalog`",
        "http://localhost:1234",
      ]),
    ).toEqual([]);
    expect(claude).not.toContain("`content`, `catalog` and `portfolio`");
  });
});
