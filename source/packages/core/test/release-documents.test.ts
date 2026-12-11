import { describe, expect, it } from "vitest";
import {
  releaseChoiceInForce,
  signedCopyBlobName,
  validateReleaseChange,
  validateReleaseDocument,
  validateSignatureRequestDocument,
  type ReleaseDocument,
} from "../src/release-documents";

const no = { share: false } as const;
const release = (more: Partial<ReleaseDocument> = {}): ReleaseDocument => ({
  id: "r1",
  type: "release",
  bookingId: "b1",
  signer: { name: "Cy Dee", email: "cy@example.com", role: "client" },
  choice: "pet_only",
  partnerSharing: no,
  rulesAccepted: true,
  signedAt: "2026-05-01T17:00:00.000Z",
  textVersion: "1.0",
  rulesTextVersion: "1.0",
  signedCopyBlob: signedCopyBlobName("r1"),
  changes: [],
  updatedAt: "2026-05-01T17:00:00.000Z",
  ...more,
});
const NOW = "2026-06-10T15:00:00.000Z";
const change = (more = {}) => ({
  choice: "private",
  partnerSharing: no,
  receivedOn: "2026-06-01",
  ...more,
});

describe("F-15 release documents", () => {
  it("F-15 AC-011 stores the signer, versions, time and copy name", () => {
    const parsed = validateReleaseDocument(release());
    expect(parsed).toEqual({ ok: true, value: release() });
    expect(release().signedCopyBlob).toBe("r1.pdf");
  });

  it.each([
    ["type", { type: "booking" }, "invalid_document_type"],
    ["signedAt", { signedAt: "yesterday" }, "invalid_time"],
    ["rulesTextVersion", { rulesTextVersion: "" }, "required"],
    ["choice", { choice: "all" }, "release_choice_required"],
  ])("F-15 AC-011 refuses a bad %s", (field, bad, code) => {
    expect(validateReleaseDocument({ ...release(), ...bad })).toEqual({
      ok: false,
      error: { code, path: [field] },
    });
  });

  it("F-15 AC-011 accepts a pending and a signed request, refuses a bad status", () => {
    const base = {
      id: "s1",
      type: "signatureRequest",
      bookingId: "b1",
      adult: { name: "Bob", email: "bob@example.com" },
      tokenHash: "abc",
      createdAt: NOW,
      updatedAt: NOW,
    };
    expect(
      validateSignatureRequestDocument({ ...base, status: "pending" }).ok,
    ).toBe(true);
    expect(
      validateSignatureRequestDocument({
        ...base,
        status: "signed",
        releaseId: "r2",
      }).ok,
    ).toBe(true);
    expect(
      validateSignatureRequestDocument({ ...base, status: "signed" }).ok,
    ).toBe(false);
    expect(
      validateSignatureRequestDocument({ ...base, status: "open" }).ok,
    ).toBe(false);
  });
});

describe("F-15 choice in force", () => {
  const rec = (receivedOn: string, choice: "private" | "full_promotion") => ({
    choice,
    partnerSharing: no,
    receivedOn,
    recordedAt: NOW,
  });

  it("F-15 AC-031 is the signed choice without changes", () => {
    expect(releaseChoiceInForce(release())).toEqual({
      choice: "pet_only",
      partnerSharing: no,
    });
  });

  it("F-15 AC-031 is the change with the latest received date", () => {
    const r = release({
      changes: [
        rec("2026-06-05", "full_promotion"),
        rec("2026-06-02", "private"),
      ],
    });
    expect(releaseChoiceInForce(r).choice).toBe("full_promotion");
  });

  it("F-15 AC-031 shows a withdrawn partner sharing", () => {
    const r = release({
      partnerSharing: { share: true, partnerName: "Paws" },
      changes: [rec("2026-06-02", "private")],
    });
    expect(releaseChoiceInForce(r).partnerSharing).toEqual(no);
  });

  it("F-15 AC-036 the later record wins a tie", () => {
    const r = release({
      changes: [
        rec("2026-06-02", "private"),
        rec("2026-06-02", "full_promotion"),
      ],
    });
    expect(releaseChoiceInForce(r).choice).toBe("full_promotion");
  });
});

describe("F-15 validateReleaseChange", () => {
  it("F-15 AC-035 appends the change with its date", () => {
    const r = validateReleaseChange(change(), release(), "2026-06-10", NOW);
    expect(r.ok && r.value.changes).toEqual([
      {
        choice: "private",
        partnerSharing: no,
        receivedOn: "2026-06-01",
        recordedAt: NOW,
      },
    ]);
    expect(r.ok && r.value.updatedAt).toBe(NOW);
  });

  it.each(["2026-06-10", "2026-05-01"])(
    "F-15 AC-035 accepts %s (today, and the signing day)",
    (receivedOn) => {
      expect(
        validateReleaseChange(
          change({ receivedOn }),
          release(),
          "2026-06-10",
          NOW,
        ).ok,
      ).toBe(true);
    },
  );

  it("F-15 AC-035 accepts a partner sharing with a name", () => {
    const r = validateReleaseChange(
      change({
        choice: "full_promotion",
        partnerSharing: { share: true, partnerName: "Paws" },
      }),
      release(),
      "2026-06-10",
      NOW,
    );
    expect(r.ok).toBe(true);
  });

  it("F-15 AC-036 never edits the release", () => {
    const original = release();
    const before = release();
    const r = validateReleaseChange(change(), original, "2026-06-10", NOW);
    expect(original).toEqual(before);
    expect(r.ok && r.value.textVersion).toBe("1.0");
    expect(r.ok && r.value.signedCopyBlob).toBe("r1.pdf");
    expect(r.ok && r.value.choice).toBe("pet_only");
  });

  it.each([
    [
      "a future date",
      change({ receivedOn: "2026-06-11" }),
      "invalid_date",
      ["receivedOn"],
    ],
    [
      "before the signing",
      change({ receivedOn: "2026-04-30" }),
      "invalid_date",
      ["receivedOn"],
    ],
    [
      "a bad date",
      change({ receivedOn: "2026-02-30" }),
      "invalid_date",
      ["receivedOn"],
    ],
    [
      "no date",
      { choice: "private", partnerSharing: no },
      "required",
      ["receivedOn"],
    ],
    [
      "no choice",
      { partnerSharing: no, receivedOn: "2026-06-01" },
      "release_choice_required",
      ["choice"],
    ],
    [
      "a partner without a name",
      change({ partnerSharing: { share: true, partnerName: " " } }),
      "partner_name_required",
      ["partnerSharing", "partnerName"],
    ],
  ])("F-15 AC-037 refuses %s", (_label, input, code, path) => {
    expect(validateReleaseChange(input, release(), "2026-06-10", NOW)).toEqual({
      ok: false,
      error: { code, path },
    });
  });

  it("F-15 AC-037 refuses a change on a missing release", () => {
    expect(
      validateReleaseChange(change(), undefined, "2026-06-10", NOW),
    ).toEqual({
      ok: false,
      error: { code: "not_found" },
    });
  });
});
