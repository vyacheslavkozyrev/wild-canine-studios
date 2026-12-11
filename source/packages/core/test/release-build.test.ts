import { describe, expect, it } from "vitest";
import type { Service } from "../src/index";
import {
  DEFAULT_PRICING_SETTINGS,
  LAUNCH_SERVICES,
  buildAdultRelease,
  buildClientRelease,
  buildRequestedBooking,
  buildSignatureRequests,
  signingLinkState,
  validateBookingDocument,
  validateReleaseDocument,
  validateSessionRequest,
  validateSignatureRequestDocument,
  type BookingDocument,
  type SignatureRequestDocument,
} from "../src/index";

const standard = LAUNCH_SERVICES[2] as Service;
const now = new Date("2026-12-03T18:00:00Z");
const texts = { rulesTextVersion: "2", releaseTextVersion: "3" };

function request(extra: object = {}) {
  const parsed = validateSessionRequest(
    {
      serviceId: standard.id,
      client: { name: "Ann Lee", email: "ann@x.com", phone: "+1 847 555 0100" },
      location: "Elm Park",
      pets: [{ name: "Rex", breed: "Beagle", age: "3" }],
      preferredChoices: [{ date: "2026-12-12", band: "morning" }],
      language: "en",
      adultConfirmed: true,
      rulesAccepted: true,
      rulesTextVersion: "9",
      release: {
        choice: "pet_only",
        partnerSharing: { share: true, partnerName: "Groomer Co" },
        releaseTextVersion: "9",
      },
      signature: { fullName: "Ann Lee", consent: true },
      childrenFirstNames: [],
      otherAdults: [{ name: "Bo Lee", email: "bo@x.com" }],
      ...extra,
    },
    now,
  );
  if (!parsed.ok) throw new Error("fixture invalid");
  return parsed.value;
}

function booking(extra: Partial<BookingDocument> = {}): BookingDocument {
  const built = buildRequestedBooking(
    request(),
    standard,
    DEFAULT_PRICING_SETTINGS,
    undefined,
    now,
    "b1",
  );
  if (!built.ok) throw new Error("fixture invalid");
  return { ...built.value, ...extra };
}

function pending(): SignatureRequestDocument {
  const built = buildSignatureRequests(booking(), ["h1"], ["s1"], now);
  if (!built.ok) throw new Error("fixture invalid");
  return built.value[0] as SignatureRequestDocument;
}

const adultInput = {
  choice: "private",
  partnerSharing: { share: false },
  fullName: "Bo Lee",
  consent: true,
  textVersion: "1",
};

describe("F-15 release records", () => {
  it("F-15 AC-011 builds the client's release from the booking, the clock and the texts", () => {
    const release = buildClientRelease(request(), booking(), texts, now, "r1");
    expect(release).toMatchObject({
      id: "r1",
      bookingId: "b1",
      signer: { name: "Ann Lee", email: "ann@x.com", role: "client" },
      choice: "pet_only",
      partnerSharing: { share: true, partnerName: "Groomer Co" },
      rulesAccepted: true,
      signedAt: now.toISOString(),
      textVersion: "3",
      rulesTextVersion: "2",
      signedCopyBlob: "r1.pdf",
      changes: [],
    });
    expect(validateReleaseDocument(release).ok).toBe(true);
  });

  it("F-15 AC-011 the role is parent or guardian when a child is named", () => {
    const withChild = booking({ childrenFirstNames: ["Mia"] });
    const release = buildClientRelease(request(), withChild, texts, now, "r1");
    expect(release.signer.role).toBe("parent_or_guardian");
  });

  it("F-15 AC-014 the requested booking stores the children and the adults", () => {
    const stored = booking();
    expect(stored.otherAdults).toEqual([{ name: "Bo Lee", email: "bo@x.com" }]);
    const withKids = buildRequestedBooking(
      request({ childrenFirstNames: ["Mia", "Leo"] }),
      standard,
      DEFAULT_PRICING_SETTINGS,
      undefined,
      now,
      "b2",
    );
    expect(withKids).toMatchObject({
      ok: true,
      value: { childrenFirstNames: ["Mia", "Leo"] },
    });
    expect(validateBookingDocument(stored).ok).toBe(true);
  });

  it("F-15 AC-014 builds one pending signature request for each adult", () => {
    const two = booking({
      otherAdults: [
        { name: "Bo", email: "bo@x.com" },
        { name: "Cy", email: "cy@x.com" },
      ],
    });
    const built = buildSignatureRequests(two, ["h1", "h2"], ["s1", "s2"], now);
    expect(built).toMatchObject({
      ok: true,
      value: [
        { id: "s1", bookingId: "b1", tokenHash: "h1", status: "pending" },
        { id: "s2", adult: { name: "Cy", email: "cy@x.com" }, tokenHash: "h2" },
      ],
    });
    if (built.ok) {
      expect(
        built.value.every((r) => validateSignatureRequestDocument(r).ok),
      ).toBe(true);
    }
  });

  it("F-15 AC-014 refuses hashes or ids that do not match the adults, and builds none for no adults", () => {
    expect(buildSignatureRequests(booking(), [], ["s1"], now).ok).toBe(false);
    expect(buildSignatureRequests(booking(), ["h"], [], now).ok).toBe(false);
    const none = booking({ otherAdults: [] });
    expect(buildSignatureRequests(none, [], [], now)).toEqual({
      ok: true,
      value: [],
    });
  });

  it("F-15 AC-019 an adult's release has the other adult role, the request's name and email, and marks the request signed", () => {
    const built = buildAdultRelease(
      pending(),
      adultInput,
      booking(),
      texts,
      now,
      "r2",
    );
    expect(built).toMatchObject({
      ok: true,
      value: {
        release: {
          id: "r2",
          signer: { name: "Bo Lee", email: "bo@x.com", role: "other_adult" },
          choice: "private",
          rulesAccepted: false,
          signedCopyBlob: "r2.pdf",
          textVersion: "3",
        },
        request: { status: "signed", releaseId: "r2", tokenHash: "h1" },
      },
    });
  });

  it.each([
    ["no consent", { consent: false }, "consent_required"],
    ["a one-letter name", { fullName: "B" }, "invalid_text"],
    ["no choice", { choice: undefined }, "release_choice_required"],
    [
      "partner on without a name",
      { partnerSharing: { share: true } },
      "partner_name_required",
    ],
  ])("F-15 AC-019 refuses %s and stores nothing", (_name, change, code) => {
    const built = buildAdultRelease(
      pending(),
      { ...adultInput, ...change },
      booking(),
      texts,
      now,
      "r2",
    );
    expect(built).toMatchObject({ ok: false, error: { code } });
  });

  it("F-15 AC-042 refuses a field outside the signing body, naming only its path", () => {
    const built = buildAdultRelease(
      pending(),
      { ...adultInput, role: "client" },
      booking(),
      texts,
      now,
      "r2",
    );
    expect(built).toEqual({
      ok: false,
      error: { code: "unknown_field", path: ["role"] },
    });
  });

  it("F-15 AC-020 a signed request, and a second signing, are closed", () => {
    const first = buildAdultRelease(
      pending(),
      adultInput,
      booking(),
      texts,
      now,
      "r2",
    );
    if (!first.ok) throw new Error("fixture invalid");
    expect(signingLinkState(booking(), first.value.request, now)).toBe(
      "closed",
    );
    expect(
      buildAdultRelease(
        first.value.request,
        adultInput,
        booking(),
        texts,
        now,
        "r3",
      ),
    ).toMatchObject({ ok: false, error: { code: "link_closed" } });
  });

  it.each([
    ["declined", { status: "declined" as const }],
    ["cancelled by the client", { status: "cancelled_by_client" as const }],
    ["cancelled by the studio", { status: "cancelled_by_studio" as const }],
    ["the agreed date passed", { agreedTime: "2026-12-02T20:00:00.000Z" }],
    [
      "every choice passed",
      { preferredChoices: [{ date: "2026-12-02", band: "morning" as const }] },
    ],
  ])(
    "F-15 AC-020 the link is closed when the booking is %s",
    (_name, extra) => {
      expect(signingLinkState(booking(extra), pending(), now)).toBe("closed");
    },
  );

  it("F-15 AC-020 the link is open before the session date and on it, by Chicago time", () => {
    expect(signingLinkState(booking(), pending(), now)).toBe("open");
    const onTheDay = new Date("2026-12-13T05:30:00Z"); // 23:30 on 12-12 in Chicago
    expect(signingLinkState(booking(), pending(), onTheDay)).toBe("open");
    const after = new Date("2026-12-13T06:30:00Z"); // 00:30 on 12-13 in Chicago
    expect(signingLinkState(booking(), pending(), after)).toBe("closed");
  });

  it("F-15 AC-020 a request of another booking, or an invalid clock, is closed", () => {
    expect(signingLinkState(booking({ id: "other" }), pending(), now)).toBe(
      "closed",
    );
    expect(signingLinkState(booking(), pending(), new Date("x"))).toBe(
      "closed",
    );
  });

  it("F-15 AC-020 a closed link stores nothing and answers one error", () => {
    const declined = booking({ status: "declined" });
    expect(
      buildAdultRelease(pending(), adultInput, declined, texts, now, "r2"),
    ).toEqual({
      ok: false,
      error: { code: "link_closed" },
    });
  });

  it("F-15 AC-012 the signers the booking needs follow the request's children and adults", () => {
    const stored = booking({ childrenFirstNames: ["Mia"] });
    expect(
      buildClientRelease(request(), stored, texts, now, "r1").signer.role,
    ).toBe("parent_or_guardian");
    expect(stored.otherAdults).toHaveLength(1);
  });
});
