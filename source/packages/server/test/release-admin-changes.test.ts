import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_PRICING_SETTINGS,
  LAUNCH_SERVICES,
  PRICING_SETTINGS_ID,
  releaseChoiceInForce,
  type Service,
} from "@wcs/core";
import {
  createInMemoryReleaseCopyQueue,
  createMemoryRepositories,
  createRequestGuard,
  readSigningPage,
  recordReleaseChange,
  requestSession,
  resendCopy,
  resendSigningLink,
  signRelease,
  type AdultSigningLink,
  type SessionReceipt,
} from "../src/index";
import * as samples from "./contracts/samples";
import { publishReleaseTexts } from "./release-setup";

const [, , standard] = LAUNCH_SERVICES as [Service, Service, Service];
const now = new Date("2026-12-03T18:00:00Z");
const at = now.toISOString();

const request = {
  serviceId: standard.id,
  client: { name: "Ann Lee", email: "ann@x.com", phone: "+1 847 555 0100" },
  location: "Elm Park",
  pets: [{ name: "Rex", breed: "Beagle", age: "3" }],
  concerns: "shy",
  preferredChoices: [{ date: "2026-12-12", band: "morning" }],
  language: "en",
  adultConfirmed: true,
  rulesAccepted: true,
  rulesTextVersion: "v0.1",
  release: {
    choice: "pet_only",
    partnerSharing: { share: false },
    releaseTextVersion: "v0.1",
  },
  signature: { fullName: "Ann Lee", consent: true },
  childrenFirstNames: [],
  otherAdults: [{ name: "Bob Lee", email: "bob@x.com" }],
};

async function setup() {
  const repositories = createMemoryRepositories();
  await repositories.services.put({
    ...standard,
    type: "service",
    updatedAt: at,
  });
  await repositories.pricingSettings.put({
    ...DEFAULT_PRICING_SETTINGS,
    id: PRICING_SETTINGS_ID,
    type: "pricingSettings",
    updatedAt: at,
  });
  await repositories.studioSettings.put(samples.studioSettings);
  await publishReleaseTexts(repositories);
  const queue = createInMemoryReleaseCopyQueue();
  let adults: readonly AdultSigningLink[] = [];
  let n = 0;
  const stored = await requestSession(request, {
    repositories,
    guard: createRequestGuard<SessionReceipt>(() => now),
    queue,
    address: "198.51.100.1",
    now,
    newId: () => `id-${++n}`,
    onStored: (_booking, links) => {
      adults = links;
    },
  });
  expect(stored.ok).toBe(true);
  queue.messages.length = 0;
  const sendEmail = vi.fn(async (input: { key: string; data: object }) => {
    void input;
    return { ok: true as const };
  });
  const guard = createRequestGuard<unknown>(() => now);
  const sign = (token: string) =>
    signRelease(
      token,
      {
        choice: "private",
        partnerSharing: { share: false },
        fullName: "Bob Lee",
        consent: true,
        textVersion: "v0.1",
      },
      {
        repositories,
        guard,
        queue,
        email: { sendEmail } as never,
        address: "203.0.113.5",
        now,
        newId: () => `sig-${++n}`,
      },
    );
  const read = (token: string) =>
    readSigningPage(token, {
      repositories,
      guard,
      address: "203.0.113.6",
      now,
    });
  const [bob] = adults as [AdultSigningLink];
  const ctx = { repositories, now, email: { sendEmail } as never };
  return { repositories, queue, sendEmail, bob, sign, read, ctx };
}

describe("resendSigningLink", () => {
  it("F-15 AC-033 replaces the token, kills the old link and sends the request again", async () => {
    const { bob, read, sendEmail, ctx } = await setup();
    const result = await resendSigningLink("id-1", 0, ctx);
    expect(result).toEqual({ ok: true, value: null });
    expect(await read(bob.token)).toEqual({
      ok: false,
      error: { code: "closed" },
    });
    const call = sendEmail.mock.calls.at(-1)?.[0] as {
      key: string;
      to: string;
      data: { signingLink: string };
    };
    expect(call).toMatchObject({
      key: "release-signing-request",
      to: "bob@x.com",
    });
    const token = call.data.signingLink.split("/release/")[1] ?? "";
    expect(token).not.toBe(bob.token);
    expect(await read(token)).toMatchObject({ ok: true });
  });

  it("F-15 AC-033 refuses a signed adult, a closed booking and a past session", async () => {
    const s = await setup();
    const booking = await s.repositories.bookings.get("id-1");
    if (!booking.ok || booking.value === null) throw new Error("setup");
    for (const status of ["declined", "cancelled_by_studio"] as const) {
      await s.repositories.bookings.put({ ...booking.value, status });
      expect(await resendSigningLink("id-1", 0, s.ctx)).toEqual({
        ok: false,
        error: { code: "link_closed" },
      });
    }
    await s.repositories.bookings.put(booking.value);
    expect(
      await resendSigningLink("id-1", 0, {
        ...s.ctx,
        now: new Date("2026-12-20T18:00:00Z"),
      }),
    ).toEqual({ ok: false, error: { code: "link_closed" } });
    await s.sign(s.bob.token);
    expect(await resendSigningLink("id-1", 0, s.ctx)).toEqual({
      ok: false,
      error: { code: "link_closed" },
    });
  });

  it("F-15 AC-033 answers not_found for an unknown booking or adult and sends nothing", async () => {
    const { sendEmail, ctx } = await setup();
    const before = sendEmail.mock.calls.length;
    for (const [id, index] of [
      ["nope", 0],
      ["id-1", 5],
    ] as const) {
      expect(await resendSigningLink(id, index, ctx)).toEqual({
        ok: false,
        error: { code: "not_found" },
      });
    }
    expect(sendEmail.mock.calls.length).toBe(before);
  });

  it("F-15 AC-033 reports send_failed when the email fails and the old link is already dead", async () => {
    const { ctx, bob, read } = await setup();
    const failing = {
      ...ctx,
      email: { sendEmail: async () => ({ ok: false, reason: "unavailable" }) },
    };
    expect(await resendSigningLink("id-1", 0, failing as never)).toEqual({
      ok: false,
      error: { code: "send_failed" },
    });
    expect((await read(bob.token)).ok).toBe(false);
  });

  it("F-15 AC-022 AC-033 does not reopen a request signed after the resend read it", async () => {
    const { repositories, ctx, bob, sign } = await setup();
    const signatureRequests = {
      ...repositories.signatureRequests,
      listByBooking: async (bookingId: string) => {
        const listed =
          await repositories.signatureRequests.listByBooking(bookingId);
        await sign(bob.token);
        return listed;
      },
    };
    const racing = {
      ...ctx,
      repositories: { ...repositories, signatureRequests },
    };
    expect(await resendSigningLink("id-1", 0, racing as never)).toEqual({
      ok: false,
      error: { code: "link_closed" },
    });
    const after = await repositories.signatureRequests.listByBooking("id-1");
    expect(after.ok && after.value[0]?.status).toBe("signed");
  });
});

describe("resendCopy", () => {
  it("F-15 AC-033 enqueues a signed release whose copy is pending", async () => {
    const { repositories, queue, sign, bob } = await setup();
    await sign(bob.token);
    queue.messages.length = 0;
    const list = await repositories.releases.listByBooking("id-1");
    const release = list.ok
      ? list.value.find((r) => r.signer.email === "bob@x.com")
      : undefined;
    if (release === undefined) throw new Error("setup");
    expect(
      await resendCopy("id-1", release.id, { repositories, queue }),
    ).toEqual({
      ok: true,
      value: null,
    });
    expect(queue.messages).toHaveLength(1);
    await repositories.releases.markCopySent(release.id, at);
    queue.messages.length = 0;
    expect(
      (await resendCopy("id-1", release.id, { repositories, queue })).ok,
    ).toBe(true);
    expect(queue.messages).toHaveLength(0);
  });

  it("F-15 AC-033 answers not_found for a missing release", async () => {
    const { repositories, queue } = await setup();
    expect(await resendCopy("id-1", "nope", { repositories, queue })).toEqual({
      ok: false,
      error: { code: "not_found" },
    });
    expect(queue.messages).toHaveLength(0);
  });
});

describe("recordReleaseChange", () => {
  async function signedRelease() {
    const s = await setup();
    await s.sign(s.bob.token);
    const list = await s.repositories.releases.listByBooking("id-1");
    const release = list.ok
      ? list.value.find((r) => r.signer.email === "bob@x.com")
      : undefined;
    if (release === undefined) throw new Error("setup");
    return { ...s, release };
  }
  const change = (extra: object = {}) => ({
    choice: "pet_only",
    partnerSharing: { share: true, partnerName: "Pawfect Treats" },
    receivedOn: "2026-12-04",
    ...extra,
  });

  it("F-15 AC-035 AC-036 appends the change and leaves the signed release as it was", async () => {
    const { repositories, release, ctx } = await signedRelease();
    const result = await recordReleaseChange(
      "id-1",
      release.id,
      change(),
      "2026-12-05",
      ctx,
    );
    expect(result.ok).toBe(true);
    const stored = await repositories.releases.get(release.id);
    if (!stored.ok || stored.value === null) throw new Error("missing");
    expect(stored.value.changes).toHaveLength(1);
    expect(stored.value).toMatchObject({
      choice: release.choice,
      partnerSharing: release.partnerSharing,
      textVersion: release.textVersion,
      signedAt: release.signedAt,
      signedCopyBlob: release.signedCopyBlob,
    });
    expect(releaseChoiceInForce(stored.value)).toEqual({
      choice: "pet_only",
      partnerSharing: { share: true, partnerName: "Pawfect Treats" },
    });
  });

  it("F-15 AC-037 refuses a future date, a date before the signing, a missing choice and a nameless partner, recording nothing", async () => {
    const { repositories, release, ctx } = await signedRelease();
    const cases: [object, string][] = [
      [change({ receivedOn: "2026-12-06" }), "invalid_date"],
      [change({ receivedOn: "2026-12-02" }), "invalid_date"],
      [change({ choice: undefined }), "release_choice_required"],
      [change({ partnerSharing: { share: true } }), "partner_name_required"],
    ];
    for (const [input, code] of cases) {
      const result = await recordReleaseChange(
        "id-1",
        release.id,
        input,
        "2026-12-05",
        ctx,
      );
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.code).toBe(code);
    }
    const stored = await repositories.releases.get(release.id);
    expect(stored.ok && stored.value?.changes).toEqual([]);
  });

  it("F-15 AC-038 treats another booking's release as not found for a change and a resend", async () => {
    const { repositories, release, ctx, queue } = await signedRelease();
    expect(
      await recordReleaseChange(
        "other",
        release.id,
        change(),
        "2026-12-05",
        ctx,
      ),
    ).toEqual({ ok: false, error: { code: "not_found" } });
    expect(
      await resendCopy("other", release.id, { repositories, queue }),
    ).toEqual({ ok: false, error: { code: "not_found" } });
    const stored = await repositories.releases.get(release.id);
    expect(stored.ok && stored.value?.changes).toEqual([]);
  });

  it("F-15 AC-037 refuses a change on a missing release", async () => {
    const { ctx } = await setup();
    expect(
      await recordReleaseChange("id-1", "nope", change(), "2026-12-05", ctx),
    ).toEqual({ ok: false, error: { code: "not_found" } });
  });
});
