import { describe, expect, it } from "vitest";
import { checkEmailPlaceholders } from "../src";

// booking-received: clientName required; petName, serviceName, preferredDates.
// release-signing-request: signingLink is a required link.
const ok = { en: "Hi {clientName}", es: "Hola {clientName}" };

describe("F-09 AC-003 the placeholder check", () => {
  it("F-09 AC-003 accepts catalog and studio-wide placeholders", () => {
    expect(
      checkEmailPlaceholders("booking-received", {
        subject: { en: "{studioName}: {petName}", es: "{siteUrl}" },
        body: {
          en: "{clientName} {studioEmail} {studioPhone} {ownerFirstName} {siteUrl}",
          es: "{clientName}",
        },
      }),
    ).toEqual([]);
  });

  it.each([
    [
      "an unknown placeholder",
      { subject: ok, body: { en: "{clientName} {nope}", es: "{clientName}" } },
      [{ code: "unknown_placeholder", field: ["body", "en"], name: "nope" }],
    ],
    [
      "a placeholder of another message",
      {
        subject: ok,
        body: { en: "{clientName}", es: "{clientName} {signingLink}" },
      },
      [
        {
          code: "unknown_placeholder",
          field: ["body", "es"],
          name: "signingLink",
        },
      ],
    ],
    [
      "a required placeholder missing from English",
      { subject: ok, body: { en: "Hi", es: "{clientName}" } },
      [
        {
          code: "missing_placeholder",
          field: ["body", "en"],
          name: "clientName",
        },
      ],
    ],
    [
      "a required placeholder missing from Spanish",
      { subject: ok, body: { en: "{clientName}", es: "Hola" } },
      [
        {
          code: "missing_placeholder",
          field: ["body", "es"],
          name: "clientName",
        },
      ],
    ],
    [
      "an unclosed brace",
      { subject: ok, body: { en: "{clientName} {oops", es: "{clientName}" } },
      [{ code: "malformed_placeholder", field: ["body", "en"] }],
    ],
    [
      "a stray closing brace",
      { subject: { en: "a }", es: "b" }, body: ok },
      [{ code: "malformed_placeholder", field: ["subject", "en"] }],
    ],
    [
      "a brace around a non-name",
      {
        subject: ok,
        body: { en: "{clientName} {two words} {}", es: "{clientName}" },
      },
      [{ code: "malformed_placeholder", field: ["body", "en"] }],
    ],
    [
      "a placeholder with a nested brace",
      {
        subject: ok,
        body: { en: "{clientName} {{petName}}", es: "{clientName}" },
      },
      [{ code: "malformed_placeholder", field: ["body", "en"] }],
    ],
  ])("F-09 AC-003 reports %s", (_name, input, expected) => {
    expect(checkEmailPlaceholders("booking-received", input)).toEqual(expected);
  });

  it("F-09 AC-003 reports a link placeholder in a subject", () => {
    expect(
      checkEmailPlaceholders("release-signing-request", {
        subject: { en: "Sign {signingLink}", es: "Firme" },
        body: {
          en: "{adultName} {clientName} {signingLink}",
          es: "{adultName} {clientName} {signingLink}",
        },
      }),
    ).toEqual([
      {
        code: "link_in_subject",
        field: ["subject", "en"],
        name: "signingLink",
      },
    ]);
  });

  it("F-09 AC-003 checks a studio message in English only", () => {
    expect(
      checkEmailPlaceholders("new-booking-request", {
        subject: { en: "New" },
        body: { en: "{nope}" },
      }).map((p) => p.code),
    ).toEqual(["unknown_placeholder", "missing_placeholder"]);
  });

  it("F-09 AC-003 never carries the text, only the name and the field", () => {
    const problems = checkEmailPlaceholders("booking-received", {
      subject: ok,
      body: { en: "private words {clientName} {x y", es: "{clientName}" },
    });
    expect(JSON.stringify(problems)).not.toContain("private");
  });

  it("F-09 AC-003 returns nothing for an unknown key", () => {
    expect(checkEmailPlaceholders("nope", { subject: ok, body: ok })).toEqual(
      [],
    );
  });
});
