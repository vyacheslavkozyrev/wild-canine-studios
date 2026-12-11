import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_PRICING_SETTINGS,
  LAUNCH_SERVICES,
  PRICING_SETTINGS_ID,
  signedCopyBlobName,
  type Service,
} from "@wcs/core";
import {
  createInMemoryReleaseCopyQueue,
  createMemoryRepositories,
  bookingDetail,
  createRequestGuard,
  listBookingRequests,
  signRelease,
  requestSession,
  type AdultSigningLink,
  type SessionReceipt,
} from "../src/index";
import { createMemoryAgreementStore } from "../src/release/agreement-store";
import { publishReleaseTexts } from "./release-setup";

const [, , standard] = LAUNCH_SERVICES as [Service, Service, Service];
const now = new Date("2026-12-03T18:00:00Z");
const at = now.toISOString();

const request = (language: "en" | "es" = "en") => ({
  serviceId: standard.id,
  client: { name: "Ann Lee", email: "ann@x.com", phone: "+1 847 555 0100" },
  location: "Elm Park",
  pets: [{ name: "Rex", breed: "Beagle", age: "3" }],
  concerns: "shy",
  preferredChoices: [{ date: "2026-12-12", band: "morning" }],
  language,
  adultConfirmed: true,
  rulesAccepted: true,
  rulesTextVersion: "v0.1",
  release: {
    choice: "pet_only",
    partnerSharing: { share: false },
    releaseTextVersion: "v0.1",
  },
  signature: { fullName: "Ann Lee", consent: true },
  childrenFirstNames: ["Mia"],
  otherAdults: [
    { name: "Bob Lee", email: "bob@x.com" },
    { name: "Cy Lee", email: "cy@x.com" },
  ],
});

const signing = (extra: object = {}) => ({
  choice: "private",
  partnerSharing: { share: false },
  fullName: "Bob Lee",
  consent: true,
  textVersion: "v0.1",
  ...extra,
});

async function setup(language: "en" | "es" = "en") {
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
  await publishReleaseTexts(repositories);
  const queue = createInMemoryReleaseCopyQueue();
  let adults: readonly AdultSigningLink[] = [];
  let n = 0;
  const stored = await requestSession(request(language), {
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
  let visitors = 0;
  const context = (overrides: object = {}) => ({
    repositories,
    guard,
    queue,
    email: { sendEmail } as never,
    address: `203.0.113.${++visitors}`,
    now,
    newId: () => `sig-${++n}`,
    ...overrides,
  });
  const [bob, cy] = adults as [AdultSigningLink, AdultSigningLink];
  return { repositories, queue, sendEmail, context, bob, cy };
}

async function signed() {
  const s = await setup();
  const store = createMemoryAgreementStore();
  const ctx = { repositories: s.repositories, store, now };
  const list = await s.repositories.bookings.list();
  if (!list.ok) throw new Error("setup");
  const booking = list.value[0];
  if (booking === undefined) throw new Error("setup");
  return { ...s, store, ctx, booking };
}

describe("listBookingRequests", () => {
  it("F-15 AC-029 lists newest first with the client, service, status and 'n of m signed'", async () => {
    const { repositories, ctx, booking, context, bob } = await signed();
    await repositories.bookings.put({
      ...booking,
      id: "older",
      createdAt: "2026-12-01T10:00:00.000Z",
      client: { ...booking.client, name: "Old Client" },
    });
    const first = await listBookingRequests(ctx);
    expect(first.ok && first.value.map((r) => r.id)).toEqual([
      booking.id,
      "older",
    ]);
    expect(first.ok && first.value[0]).toMatchObject({
      clientName: "Ann Lee",
      serviceName: standard.name.en,
      status: booking.status,
      signedCount: 1,
      requiredCount: 3,
      releaseSummary: "1 of 3 signed",
    });
    expect(first.ok && first.value[1]?.releaseSummary).toBe("0 of 3 signed");
    const done = await signRelease(bob.token, signing(), context());
    expect(done.ok).toBe(true);
    const after = await listBookingRequests(ctx);
    expect(after.ok && after.value[0]?.releaseSummary).toBe("2 of 3 signed");
  });

  it("F-15 AC-029 answers unavailable when the store fails", async () => {
    const { repositories, ctx } = await signed();
    vi.spyOn(repositories.bookings, "list").mockResolvedValue({
      ok: false,
      error: { code: "unavailable" },
    } as never);
    expect(await listBookingRequests(ctx)).toEqual({
      ok: false,
      error: "unavailable",
    });
  });
});

describe("bookingDetail", () => {
  it("F-15 AC-030 shows each required signer with status, choice, versions and copy state", async () => {
    const { ctx, booking, context, bob } = await signed();
    await signRelease(
      bob.token,
      signing({
        choice: "full_promotion",
        partnerSharing: { share: true, partnerName: "Acme" },
      }),
      context(),
    );
    const detail = await bookingDetail(booking.id, ctx);
    if (!detail.ok) throw new Error("detail");
    const { signers, booking: b } = detail.value;
    expect(b).toMatchObject({
      id: booking.id,
      location: "Elm Park",
      language: "en",
    });
    expect(signers.map((s) => [s.role, s.name, s.signed])).toEqual([
      ["parent_or_guardian", "Ann Lee", true],
      ["other_adult", "Bob Lee", true],
      ["other_adult", "Cy Lee", false],
    ]);
    expect(signers[1]).toMatchObject({
      adultIndex: 0,
      email: "bob@x.com",
      release: {
        choice: "full_promotion",
        partnerSharing: { share: true, partnerName: "Acme" },
        releaseTextVersion: "v0.1",
        rulesTextVersion: "v0.1",
        copySent: false,
      },
    });
    expect(signers[2]?.release).toBeUndefined();
    expect(detail.value.releaseSummary).toBe("2 of 3 signed");
  });

  it("F-15 AC-033 shows when the link of an adult who has not signed was last sent, and nothing for a signed one", async () => {
    const { ctx, booking, context, bob } = await signed();
    await signRelease(bob.token, signing(), context());
    const detail = await bookingDetail(booking.id, ctx);
    if (!detail.ok) throw new Error("detail");
    const [client, signedAdult, missing] = detail.value.signers;
    expect(client?.linkSentAt).toBeUndefined();
    expect(signedAdult?.linkSentAt).toBeUndefined();
    expect(missing?.linkSentAt).toBe(at);
  });

  it("F-15 AC-030 matches another adult's release by email regardless of case, as core does", async () => {
    const { repositories, ctx, booking, context, bob } = await signed();
    await signRelease(bob.token, signing(), context());
    await repositories.bookings.put({
      ...booking,
      otherAdults: [
        { name: "Bob Lee", email: " BOB@X.COM " },
        { name: "Cy Lee", email: "cy@x.com" },
      ],
    });
    const detail = await bookingDetail(booking.id, ctx);
    if (!detail.ok) throw new Error("detail");
    expect(detail.value.signers.map((s) => s.signed)).toEqual([
      true,
      true,
      false,
    ]);
    expect(detail.value.releaseSummary).toBe("2 of 3 signed");
  });

  it("F-15 AC-030 answers unavailable when the signature requests cannot be read", async () => {
    const { repositories, ctx, booking } = await signed();
    vi.spyOn(repositories.signatureRequests, "listByBooking").mockResolvedValue(
      { ok: false, error: "unavailable" } as never,
    );
    expect(await bookingDetail(booking.id, ctx)).toEqual({
      ok: false,
      error: "unavailable",
    });
  });

  it("F-15 AC-030 answers unavailable when the releases cannot be read", async () => {
    const { repositories, ctx, booking } = await signed();
    vi.spyOn(repositories.releases, "listByBooking").mockResolvedValue({
      ok: false,
      error: "unavailable",
    } as never);
    expect(await bookingDetail(booking.id, ctx)).toEqual({
      ok: false,
      error: "unavailable",
    });
  });

  it("F-15 AC-030 an unknown id is not_found", async () => {
    const { ctx } = await signed();
    expect(await bookingDetail("nope", ctx)).toEqual({
      ok: false,
      error: "not_found",
    });
  });

  it("F-15 AC-031 shows the latest change as the choice in force, the history and a withdrawn sharing", async () => {
    const { repositories, ctx, booking } = await signed();
    const list = await repositories.releases.listByBooking(booking.id);
    const release = list.ok ? list.value[0] : undefined;
    if (release === undefined) throw new Error("release");
    const changes = [
      {
        choice: "portfolio_only" as const,
        partnerSharing: { share: false as const },
        receivedOn: "2026-12-05",
        recordedAt: "2026-12-05T15:00:00.000Z",
      },
      {
        choice: "private" as const,
        partnerSharing: { share: false as const },
        receivedOn: "2026-12-09",
        recordedAt: "2026-12-09T15:00:00.000Z",
      },
    ];
    await repositories.releases.put({ ...release, changes });
    const detail = await bookingDetail(booking.id, ctx);
    if (!detail.ok) throw new Error("detail");
    const view = detail.value.signers[0]?.release;
    expect(view).toMatchObject({
      signedChoice: "pet_only",
      choice: "private",
      partnerSharing: { share: false },
    });
    expect(view?.changes).toEqual(changes);
  });

  it("F-15 AC-032 issues a link through the store only for a stored copy", async () => {
    const { repositories, store, ctx, booking } = await signed();
    const list = await repositories.releases.listByBooking(booking.id);
    const release = list.ok ? list.value[0] : undefined;
    if (release === undefined) throw new Error("release");
    const none = await bookingDetail(booking.id, ctx);
    expect(none.ok && none.value.copyLinks).toEqual({});
    await store.put(signedCopyBlobName(release.id), new Uint8Array([1]));
    const spy = vi.spyOn(store, "downloadUrl");
    const withCopy = await bookingDetail(booking.id, ctx);
    expect(withCopy.ok && withCopy.value.copyLinks).toEqual({
      [release.id]: `memory://agreements/${release.id}.pdf`,
    });
    expect(spy).toHaveBeenCalledWith(`${release.id}.pdf`, now);
  });
});
