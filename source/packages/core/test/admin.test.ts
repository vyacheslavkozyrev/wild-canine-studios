import { describe, expect, it } from "vitest";
import {
  ADMIN_SIGN_IN_REFUSALS,
  adminSignInDecision,
  type AdminSignInInput,
  type AdminSignInRefusal,
} from "../src/admin";

const allowed = "studio@example.com";

const refusals: [string, AdminSignInInput, AdminSignInRefusal][] = [
  [
    "a different email",
    {
      email: "other@example.com",
      emailVerified: true,
      allowedEmail: allowed,
    },
    "not_allowed",
  ],
  [
    "an email that only contains the allowed one",
    {
      email: "x.studio@example.com",
      emailVerified: true,
      allowedEmail: allowed,
    },
    "not_allowed",
  ],
  [
    "an unverified email",
    { email: allowed, emailVerified: false, allowedEmail: allowed },
    "email_not_verified",
  ],
  [
    "a missing verified flag",
    { email: allowed, emailVerified: undefined, allowedEmail: allowed },
    "email_not_verified",
  ],
  [
    "a verified flag that is not a boolean",
    { email: allowed, emailVerified: "true", allowedEmail: allowed },
    "email_not_verified",
  ],
  [
    "a missing email",
    { email: undefined, emailVerified: true, allowedEmail: allowed },
    "email_missing",
  ],
  [
    "an empty email",
    { email: "   ", emailVerified: true, allowedEmail: allowed },
    "email_missing",
  ],
  [
    "an email that is not a string",
    { email: 42, emailVerified: true, allowedEmail: allowed },
    "email_missing",
  ],
  [
    "a missing allowed address",
    { email: allowed, emailVerified: true, allowedEmail: undefined },
    "allow_list_empty",
  ],
  [
    "an empty allowed address",
    { email: allowed, emailVerified: true, allowedEmail: "" },
    "allow_list_empty",
  ],
  [
    "an allowed address of spaces",
    { email: "  ", emailVerified: true, allowedEmail: "   " },
    "allow_list_empty",
  ],
];

describe("admin sign-in decision", () => {
  it.each<[string, AdminSignInInput]>([
    [
      "the exact address",
      { email: allowed, emailVerified: true, allowedEmail: allowed },
    ],
    [
      "another case",
      {
        email: "Studio@Example.COM",
        emailVerified: true,
        allowedEmail: allowed,
      },
    ],
    [
      "surrounding spaces in the email",
      {
        email: "  studio@example.com ",
        emailVerified: true,
        allowedEmail: allowed,
      },
    ],
    [
      "spaces and case in the allowed address",
      {
        email: allowed,
        emailVerified: true,
        allowedEmail: " STUDIO@example.com  ",
      },
    ],
  ])("F-08 AC-002 accepts %s", (_name, input) => {
    expect(adminSignInDecision(input)).toEqual({ accepted: true });
  });

  it.each(refusals)("F-08 AC-002 refuses %s", (_name, input, reason) => {
    expect(adminSignInDecision(input)).toEqual({ accepted: false, reason });
  });

  it("F-08 AC-002 gives every refusal reason code its own case", () => {
    const covered = new Set(refusals.map(([, , reason]) => reason));
    expect([...covered].sort()).toEqual([...ADMIN_SIGN_IN_REFUSALS].sort());
  });

  it("F-08 AC-002 never puts an address in a refusal", () => {
    const decision = adminSignInDecision({
      email: "other@example.com",
      emailVerified: true,
      allowedEmail: allowed,
    });
    expect(JSON.stringify(decision)).not.toContain("@");
  });
});
