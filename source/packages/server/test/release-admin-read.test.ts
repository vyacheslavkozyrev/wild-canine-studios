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

describe("F-16 admin list and detail", () => {
  const later = new Date("2026-12-10T12:00:00Z");

  async function withBookings() {
    const s = await signed();
    const base = s.booking;
    const put = (extra: object) =>
      s.repositories.bookings.put({ ...base, ...extra } as typeof base);
    await put({
      id: "b-conf",
      status: "confirmed",
      createdAt: "2026-12-05T10:00:00.000Z",
    });
    await put({
      id: "b-wait-old",
      status: "awaiting_deposit",
      createdAt: "2026-12-02T10:00:00.000Z",
      depositDeadline: "2026-12-09T10:00:00.000Z",
    });
    await put({
      id: "b-wait-new",
      status: "awaiting_deposit",
      createdAt: "2026-12-04T10:00:00.000Z",
      depositDeadline: "2026-12-12T10:00:00.000Z",
    });
    await put({
      id: "b-decl",
      status: "declined",
      createdAt: "2026-12-06T10:00:00.000Z",
    });
    await put({
      id: "b-cc",
      status: "cancelled_by_client",
      createdAt: "2026-12-07T10:00:00.000Z",
    });
    await put({
      id: "b-cs",
      status: "cancelled_by_studio",
      createdAt: "2026-12-08T10:00:00.000Z",
    });
    return s;
  }
  const ids = (r: Awaited<ReturnType<typeof listBookingRequests>>) =>
    r.ok ? r.value.map((row) => row.id) : [];

  it("F-16 AC-001 shows open bookings first by default and filters by state", async () => {
    const { ctx, booking } = await withBookings();
    const options = { now: later };
    const open = ids(await listBookingRequests(ctx, options));
    expect(open).toHaveLength(3);
    expect(open).not.toContain("b-conf");
    const cases = [
      ["requested", [booking.id]],
      ["awaiting_deposit", ["b-wait-new", "b-wait-old"]],
      ["confirmed", ["b-conf"]],
      ["declined", ["b-decl"]],
      ["cancelled", ["b-cs", "b-cc"]],
    ] as const;
    for (const [filter, expected] of cases) {
      expect(
        ids(await listBookingRequests(ctx, { ...options, filter })),
      ).toEqual(expected);
    }
    const all = ids(
      await listBookingRequests(ctx, { ...options, filter: "all" }),
    );
    expect(all.slice(0, 3)).toEqual(open);
    expect(all).toHaveLength(7);
  });

  it("F-16 AC-002 shows the first choice, the deadline and marks an overdue one", async () => {
    const { ctx, booking } = await withBookings();
    const list = await listBookingRequests(ctx, { now: later, filter: "all" });
    if (!list.ok) throw new Error("list");
    const row = (id: string) => list.value.find((r) => r.id === id);
    expect(row(booking.id)).toMatchObject({
      firstChoice: { kind: "preferred", date: "2026-12-12", band: "morning" },
      releaseSummary: "1 of 3 signed",
      overdue: false,
    });
    expect(row(booking.id)?.depositDeadline).toBeUndefined();
    expect(row("b-wait-old")).toMatchObject({
      depositDeadline: "2026-12-09T10:00:00.000Z",
      overdue: true,
    });
    expect(row("b-wait-new")).toMatchObject({ overdue: false });
  });

  it("F-16 AC-002 counts the preferred dates after the first", async () => {
    const { ctx, repositories, booking } = await signed();
    await repositories.bookings.put({
      ...booking,
      preferredChoices: [
        { date: "2026-12-12", band: "morning" },
        { date: "2026-12-13", band: "afternoon" },
      ],
    });
    const list = await listBookingRequests(ctx, { now });
    expect(list.ok && list.value[0]?.moreChoices).toBe(1);
    await repositories.bookings.put({
      ...booking,
      preferredChoices: [{ date: "2026-12-12", band: "morning" }],
    });
    const single = await listBookingRequests(ctx, { now });
    expect(single.ok && single.value[0]?.moreChoices).toBeUndefined();
  });

  it("F-16 AC-002 shows the held holiday slot instead of a preferred date", async () => {
    const { ctx, repositories, booking } = await signed();
    await repositories.holidayDates.put({
      id: "h1",
      type: "holidayDate",
      date: "2026-12-24",
      deliveryDate: "2026-12-30",
      published: true,
      windows: [],
      version: 1,
      updatedAt: at,
    } as never);
    await repositories.bookings.put({
      ...booking,
      holidaySlot: { holidayDateId: "h1", startTime: "10:00" },
    });
    const list = await listBookingRequests(ctx, { now });
    expect(list.ok && list.value[0]?.firstChoice).toEqual({
      kind: "holiday",
      date: "2026-12-24",
      startTime: "10:00",
    });
  });

  it("F-16 AC-003 shows the whole request with terms, referral, payments and times", async () => {
    const { ctx, repositories, booking } = await signed();
    await repositories.referrers.put({
      id: "r1",
      type: "referrer",
      name: "Pat",
      contact: "pat@x.com",
      code: "PAT10",
      sharePercent: 10,
      active: true,
      updatedAt: at,
    } as never);
    await repositories.bookings.put({
      ...booking,
      notes: "gate code 12",
      agreedTime: "2026-12-12T15:00:00.000Z",
      referral: { referrerId: "r1", discountPercent: 5 },
    });
    await repositories.payments.put({
      id: "p2",
      type: "payment",
      bookingId: booking.id,
      kind: "refund",
      amountCents: 2000,
      status: "pending",
      stripeEventIds: [],
      at: "2026-12-09T10:00:00.000Z",
      createdAt: at,
      updatedAt: at,
    });
    await repositories.payments.put({
      id: "p1",
      type: "payment",
      bookingId: booking.id,
      kind: "deposit",
      amountCents: 2000,
      status: "succeeded",
      stripeEventIds: [],
      at: "2026-12-08T10:00:00.000Z",
      createdAt: at,
      updatedAt: at,
    });
    const detail = await bookingDetail(booking.id, { ...ctx, now });
    if (!detail.ok) throw new Error("detail");
    expect(detail.value.booking).toMatchObject({
      notes: "gate code 12",
      agreedTime: "2026-12-12T15:00:00.000Z",
      referral: { code: "PAT10", discountPercent: 5 },
      terms: booking.terms,
      overdue: false,
    });
    expect(detail.value.payments.map((p) => [p.id, p.kind, p.status])).toEqual([
      ["p1", "deposit", "succeeded"],
      ["p2", "refund", "pending"],
    ]);
    expect(await bookingDetail("nope", ctx)).toEqual({
      ok: false,
      error: "not_found",
    });
  });

  it("F-16 AC-003 shows a short Stripe reference: short ids left out, long ids shortened, never whole", async () => {
    const { ctx, repositories, booking } = await signed();
    const put = (
      id: string,
      kind: "deposit" | "refund",
      ref: string | undefined,
      hour: number,
    ) =>
      repositories.payments.put({
        id,
        type: "payment",
        bookingId: booking.id,
        kind,
        amountCents: 2000,
        status: "succeeded",
        stripeEventIds: [],
        ...(ref !== undefined &&
          (kind === "deposit"
            ? { stripePaymentIntentId: ref }
            : { stripeRefundId: ref })),
        at: `2026-12-08T${String(hour).padStart(2, "0")}:00:00.000Z`,
        createdAt: at,
        updatedAt: at,
      } as never);
    await put("p-none", "deposit", undefined, 1);
    await put("p-short", "deposit", "pi_123", 2);
    await put("p-long", "deposit", "pi_3QxAbCdEfGh4f2a", 3);
    await put("p-refund", "refund", "re_1ZyXwVuTs9c0d", 4);
    const detail = await bookingDetail(booking.id, { ...ctx, now });
    if (!detail.ok) throw new Error("detail");
    const references = Object.fromEntries(
      detail.value.payments.map((p) => [p.id, p.reference]),
    );
    expect(references).toEqual({
      "p-none": undefined,
      "p-short": undefined,
      "p-long": "pi_…4f2a",
      "p-refund": "re_…9c0d",
    });
    expect(JSON.stringify(detail.value.payments)).not.toContain(
      "pi_3QxAbCdEfGh4f2a",
    );
    expect(JSON.stringify(detail.value.payments)).not.toContain(
      "re_1ZyXwVuTs9c0d",
    );
  });

  it("F-16 AC-004 offers only the actions the state allows", async () => {
    const { ctx, repositories, booking } = await signed();
    const table = [
      ["requested", ["approve", "decline"]],
      ["awaiting_deposit", ["resendPayLink", "decline"]],
      ["confirmed", ["cancelByClient", "cancelByStudio"]],
      ["declined", []],
      ["cancelled_by_client", []],
      ["cancelled_by_studio", []],
      ["in_editing", []],
      ["closed", []],
      ["expired", []],
    ] as const;
    for (const [status, expected] of table) {
      await repositories.bookings.put({ ...booking, status });
      const detail = await bookingDetail(booking.id, ctx);
      expect(detail.ok && detail.value.actions.map((a) => a.action)).toEqual(
        expected,
      );
    }
  });

  it("F-16 AC-004 shows approve disabled with its reason when the client has not signed", async () => {
    const { ctx, repositories, booking } = await signed();
    const [release] = await repositories.releases
      .listByBooking(booking.id)
      .then((r) => (r.ok ? r.value : []));
    if (release === undefined) throw new Error("release");
    await repositories.releases.delete(release.id);
    const detail = await bookingDetail(booking.id, ctx);
    expect(detail.ok && detail.value.actions).toEqual([
      {
        action: "approve",
        enabled: false,
        disabledReason: "client_release_missing",
      },
      { action: "decline", enabled: true },
    ]);
  });

  it("F-16 AC-004 enables approve when the client's release is signed", async () => {
    const { ctx, booking } = await signed();
    const detail = await bookingDetail(booking.id, ctx);
    expect(detail.ok && detail.value.actions[0]).toEqual({
      action: "approve",
      enabled: true,
    });
  });

  it("F-16 AC-005 answers unavailable when a read fails and holds no log call", async () => {
    const { ctx, repositories, booking } = await signed();
    const log = vi.spyOn(console, "log");
    const error = vi.spyOn(console, "error");
    vi.spyOn(repositories.payments, "listByBooking").mockResolvedValue({
      ok: false,
      error: { code: "unavailable" },
    } as never);
    expect(await bookingDetail(booking.id, ctx)).toEqual({
      ok: false,
      error: "unavailable",
    });
    expect(log).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });

  it("F-16 AC-007 gives the deposit wait in hours for the approve panel's deadline note", async () => {
    const { repositories, ctx, booking } = await signed();
    const stored = await bookingDetail(booking.id, ctx);
    expect(stored.ok && stored.value.depositWaitHours).toBe(48);
    await repositories.pricingSettings.put({
      ...DEFAULT_PRICING_SETTINGS,
      depositWaitHours: 72,
      id: PRICING_SETTINGS_ID,
      type: "pricingSettings",
      updatedAt: at,
    });
    const changed = await bookingDetail(booking.id, ctx);
    expect(changed.ok && changed.value.depositWaitHours).toBe(72);
  });
});
