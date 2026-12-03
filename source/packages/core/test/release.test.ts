import { describe, expect, it } from "vitest";
import type { Release, SignatureRequest, SignerRole } from "../src/entities";
import * as r from "../src/release";

const no = { share: false } as const;
const ann = { name: "Ann Lee", email: "ann@example.com" };
const booking = {
  id: "b1",
  childrenFirstNames: [] as string[],
  otherAdults: [ann, { name: "Bob Ray", email: "bob@example.com" }],
};
const may = new Date("2026-06-01T12:00:00Z");
const july = new Date("2026-07-01T12:00:00Z");

const release = (role: SignerRole = "client", more = {}): Release => ({
  id: "r1",
  bookingId: "b1",
  signer: { name: "Cy Dee", email: " ANN@example.com", role },
  choice: "pet_only",
  partnerSharing: no,
  rulesAccepted: true,
  signedAt: new Date("2026-05-01T12:00:00Z"),
  textVersion: "1.0",
  signedCopyBlob: "releases/r1.pdf",
  changes: [],
  ...more,
});
const fail = (code: string, path: unknown[]) => ({
  ok: false,
  error: { code, path },
});
const name = (partnerName?: string) => ({ share: true, partnerName });

describe("F-04 release choices", () => {
  it.each([
    ["private", no],
    ["pet_only", no],
    ["portfolio_only", no],
    ["full_promotion", name("Paws Rescue")],
  ])("F-04 AC-033 accepts %s with sharing %j", (choice, partnerSharing) => {
    const input = { choice, partnerSharing };
    expect(r.validateReleaseChoices(input)).toEqual({ ok: true, value: input });
  });

  it.each([
    [undefined, no, "release_choice_required", "choice"],
    [null, no, "release_choice_required", "choice"],
    ["all", no, "release_choice_required", "choice"],
    ["private", undefined, "invalid_input", "partnerSharing"],
    ["private", name(), "partner_name_required", "partnerName"],
    ["private", name("  "), "partner_name_required", "partnerName"],
    ["private", name("P".repeat(201)), "invalid_text", "partnerName"],
    [
      "private",
      { ...no, partnerName: "P" },
      "partner_name_not_allowed",
      "partnerName",
    ],
  ])("F-04 AC-033 rejects %j with %j: %s", (choice, sharing, code, key) => {
    const result = r.validateReleaseChoices({
      choice,
      partnerSharing: sharing,
    });
    const path = key === "partnerName" ? ["partnerSharing", key] : [key];
    expect(result).toEqual(fail(code, path));
    expect(JSON.stringify(result)).not.toMatch(/PP|"all"/);
  });
});

describe("F-04 required signers", () => {
  it.each([
    [[], "client"],
    [["Mia"], "parent_or_guardian"],
  ])("F-04 AC-034 with children %j the client signs as %s", (kids, role) => {
    expect(r.requiredSigners({ ...booking, childrenFirstNames: kids })).toEqual(
      [
        { role },
        { role: "other_adult", adultIndex: 0 },
        { role: "other_adult", adultIndex: 1 },
      ],
    );
  });

  it("F-04 AC-034 a signature request is pending until signed, once", () => {
    const pending: SignatureRequest = {
      ...{ id: "s1", bookingId: "b1", adult: ann, tokenHash: "h1" },
      status: "pending",
    };
    const signed = r.signSignatureRequest(pending, "r2");
    expect(signed).toEqual({
      ok: true,
      value: { ...pending, status: "signed", releaseId: "r2" },
    });
    if (!signed.ok) return;
    const again = r.signSignatureRequest(signed.value, "r3");
    expect(again).toEqual(fail("already_signed", ["status"]));
  });
});

describe("F-04 release status", () => {
  const adult = release("other_adult");
  const guardian = release("parent_or_guardian");
  const elsewhere = release("client", { bookingId: "b2" });
  const stranger = release("other_adult", {
    signer: { name: "Zed", email: "zed@example.com", role: "other_adult" },
  });

  it.each([
    ["nothing signed", [], [], [false, false, false]],
    ["the client only", [], [release()], [true, false, false]],
    ["an adult only", [], [adult], [false, true, false]],
    ["client and adult", [], [release(), adult], [true, true, false]],
    ["another booking", [], [elsewhere], [false, false, false]],
    ["an unnamed adult", [], [stranger], [false, false, false]],
    ["a guardian with a child", ["Mia"], [guardian], [true, false, false]],
    ["a guardian, no child", [], [guardian], [false, false, false]],
  ])("F-04 AC-035 %s", (_, kids, releases, signed) => {
    const input = { ...booking, childrenFirstNames: kids };
    const status = r.releaseStatus(input, releases);
    expect(status.signers.map((s) => s.signed)).toEqual(signed);
    expect(status.clientReleasePresent).toBe(signed[0]);
  });
});

describe("F-04 changes of choice", () => {
  const toPrivate = { choice: "private", partnerSharing: no };

  it("F-04 AC-036 a change is a new dated record; earlier ones stay", () => {
    const original = release();
    const first = r.recordReleaseChange(original, toPrivate, may);
    if (!first.ok) throw new Error(first.error.code);
    const full = { choice: "full_promotion", partnerSharing: no };
    const second = r.recordReleaseChange(first.value, full, july);
    expect(original.changes).toEqual([]);
    expect(first.value.changes).toEqual([{ ...toPrivate, changedAt: may }]);
    expect(second.ok && second.value).toMatchObject({
      choice: "pet_only",
      changes: [
        { ...toPrivate, changedAt: may },
        { ...full, changedAt: july },
      ],
    });
  });

  it.each([
    [toPrivate, "2026-04-30T12:00:00Z", fail("invalid_time", ["changedAt"])],
    [toPrivate, "invalid", fail("invalid_time", ["changedAt"])],
    [{ partnerSharing: no }, may, fail("release_choice_required", ["choice"])],
  ])("F-04 AC-036 rejects change %j at %s", (input, at, expected) => {
    const result = r.recordReleaseChange(release(), input, new Date(at));
    expect(result).toEqual(expected);
  });

  it.each(["2026-04-15T00:00:00Z", "2026-05-01T11:59:59Z", "invalid"])(
    "F-04 AC-036 no choice is in force at %s, before signing",
    (at) => expect(r.choiceInForce(release(), new Date(at))).toBeNull(),
  );

  it.each([
    ["2026-05-01T12:00:00Z", "pet_only"],
    ["2026-05-15T00:00:00Z", "pet_only"],
    ["2026-06-01T12:00:00Z", "private"],
    ["2026-06-20T00:00:00Z", "private"],
    ["2026-07-01T12:00:00Z", "full_promotion"],
  ])("F-04 AC-036 the choice in force on %s is %s", (at, choice) => {
    const changes = [
      { choice: "private", partnerSharing: no, changedAt: may },
      { choice: "full_promotion", partnerSharing: no, changedAt: july },
    ] as const;
    const inForce = r.choiceInForce(
      release("client", { changes }),
      new Date(at),
    );
    expect(inForce).toEqual({ choice, partnerSharing: no });
  });
});
