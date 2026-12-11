import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_PRICING_SETTINGS,
  LAUNCH_SERVICES,
  PRICING_SETTINGS_ID,
  type Service,
} from "@wcs/core";
import {
  createInMemoryReleaseCopyQueue,
  createMemoryRepositories,
  createRequestGuard,
  hashSigningToken,
  readSigningPage,
  requestSession,
  signRelease,
  type AdultSigningLink,
  type SessionReceipt,
} from "../src/index";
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

afterEach(() => vi.restoreAllMocks());

describe("readSigningPage", () => {
  it("F-15 AC-018 shows the service, the first name, the pet and the release text in the booking's language", async () => {
    const { context, bob } = await setup("es");
    const page = await readSigningPage(bob.token, context());
    expect(page).toEqual({
      ok: true,
      value: {
        clientFirstName: "Ann",
        petName: "Rex",
        serviceName: standard.name.es,
        sessionDates: ["2026-12-12"],
        language: "es",
        release: { version: "v0.1", title: "release", body: "release v0.1" },
      },
    });
    expect(JSON.stringify(page)).not.toMatch(/ann@x|847|Elm Park|Bob|Cy/);
  });

  it("F-15 AC-020 gives the same closed answer for an unknown, signed, replaced, declined, cancelled and past link", async () => {
    const { repositories, context, bob, cy } = await setup();
    const closed = { ok: false, error: { code: "closed" } };
    expect(await readSigningPage("nope", context())).toEqual(closed);
    expect(await readSigningPage("", context())).toEqual(closed);

    expect((await signRelease(bob.token, signing(), context())).ok).toBe(true);
    expect(await readSigningPage(bob.token, context())).toEqual(closed);

    // A resend replaces the request: the old hash is no longer stored.
    await repositories.signatureRequests.delete(cy.request.id);
    expect(await readSigningPage(cy.token, context())).toEqual(closed);

    const current = await repositories.bookings.get("id-1");
    if (!current.ok || current.value === null) throw new Error("no booking");
    for (const status of ["declined", "cancelled_by_client"] as const) {
      await repositories.bookings.put({ ...current.value, status });
      const again = await setupLink(repositories, "pending-" + status);
      expect(await readSigningPage(again, context())).toEqual(closed);
    }
    await repositories.bookings.put({ ...current.value });
    const late = await setupLink(repositories, "late");
    expect(
      await readSigningPage(
        late,
        context({ now: new Date("2026-12-20T18:00:00Z") }),
      ),
    ).toEqual(closed);
  });

  it("F-15 AC-021 is rate limited per address by the guard of the form", async () => {
    const { context, bob } = await setup();
    const shared = context();
    for (let i = 0; i < 5; i++) await readSigningPage(bob.token, shared);
    expect(await readSigningPage(bob.token, shared)).toEqual({
      ok: false,
      error: { code: "rate_limited" },
    });
    expect(
      await readSigningPage(bob.token, context({ address: "x" })),
    ).toMatchObject({ ok: true });
  });
});

async function setupLink(
  repositories: Awaited<ReturnType<typeof setup>>["repositories"],
  name: string,
): Promise<string> {
  const { newSigningToken } = await import("../src/index");
  const { token, hash } = newSigningToken();
  await repositories.signatureRequests.put({
    id: name,
    type: "signatureRequest",
    bookingId: "id-1",
    adult: { name: "Dee Lee", email: "dee@x.com" },
    tokenHash: hash,
    status: "pending",
    createdAt: at,
    updatedAt: at,
  });
  return token;
}

describe("signRelease", () => {
  it("F-15 AC-019 stores the adult's release, marks the request signed and queues the copy", async () => {
    const { repositories, queue, context, bob } = await setup();
    const result = await signRelease(bob.token, signing(), context());
    expect(result).toEqual({
      ok: true,
      value: {
        language: "en",
        choice: "private",
        partnerSharing: { share: false },
      },
    });
    const releases = await repositories.releases.listByBooking("id-1");
    expect(releases).toMatchObject({
      ok: true,
      value: [
        {},
        {
          signer: { name: "Bob Lee", email: "bob@x.com", role: "other_adult" },
          choice: "private",
          rulesAccepted: false,
          signedAt: at,
          textVersion: "v0.1",
        },
      ],
    });
    const stored = await repositories.signatureRequests.get(bob.request.id);
    expect(stored).toMatchObject({ ok: true, value: { status: "signed" } });
    expect(queue.messages).toHaveLength(1);
  });

  it.each([
    ["no choice", { choice: undefined }],
    ["no consent", { consent: false }],
    ["a one-letter name", { fullName: "B" }],
    ["partner sharing without a name", { partnerSharing: { share: true } }],
  ])("F-15 AC-019 refuses %s and stores nothing", async (_name, extra) => {
    const { repositories, queue, sendEmail, context, bob } = await setup();
    const result = await signRelease(bob.token, signing(extra), context());
    expect(result.ok).toBe(false);
    expect(result).not.toMatchObject({ error: { code: "closed" } });
    expect(await repositories.releases.listByBooking("id-1")).toMatchObject({
      value: [{}],
    });
    expect(
      await repositories.signatureRequests.get(bob.request.id),
    ).toMatchObject({ value: { status: "pending" } });
    expect(queue.messages).toEqual([]);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("F-15 AC-019 refuses a release text that is no longer the published one", async () => {
    const { context, bob } = await setup();
    const result = await signRelease(
      bob.token,
      signing({ textVersion: "v0.0" }),
      context(),
    );
    expect(result).toEqual({ ok: false, error: { code: "text_changed" } });
  });

  it("F-15 AC-020 stores nothing for a closed link", async () => {
    const { repositories, queue, context } = await setup();
    const result = await signRelease("unknown", signing(), context());
    expect(result).toEqual({ ok: false, error: { code: "closed" } });
    expect(await repositories.releases.listByBooking("id-1")).toMatchObject({
      value: [{}],
    });
    expect(queue.messages).toEqual([]);
  });

  it("F-15 AC-021 is rate limited per address", async () => {
    const { context, bob } = await setup();
    const shared = context();
    for (let i = 0; i < 5; i++)
      await signRelease(bob.token, signing({ consent: false }), shared);
    expect(await signRelease(bob.token, signing(), shared)).toEqual({
      ok: false,
      error: { code: "rate_limited" },
    });
  });

  it("F-15 AC-022 stores one release when two tabs sign at once", async () => {
    const { repositories, queue, context, bob } = await setup();
    const [a, b] = await Promise.all([
      signRelease(bob.token, signing(), context({ address: "a" })),
      signRelease(bob.token, signing(), context({ address: "b" })),
    ]);
    expect([a.ok, b.ok].sort()).toEqual([false, true]);
    const loser = a.ok ? b : a;
    expect(loser).toEqual({ ok: false, error: { code: "closed" } });
    const releases = await repositories.releases.listByBooking("id-1");
    expect(releases.ok && releases.value).toHaveLength(2);
    expect(queue.messages).toHaveLength(1);
  });

  it("F-15 AC-022 reopens the link when the release cannot be stored", async () => {
    const { repositories, context, bob } = await setup();
    vi.spyOn(repositories.releases, "put").mockRejectedValueOnce(
      new Error("x"),
    );
    expect(await signRelease(bob.token, signing(), context())).toEqual({
      ok: false,
      error: { code: "unavailable" },
    });
    expect(await readSigningPage(bob.token, context())).toMatchObject({
      ok: true,
    });
  });

  it("F-15 AC-022 keeps a replaced request replaced when the release cannot be stored", async () => {
    const { repositories, context, bob } = await setup();
    vi.spyOn(repositories.releases, "put").mockImplementationOnce(async () => {
      const current = await repositories.signatureRequests.getByTokenHash(
        hashSigningToken(bob.token),
      );
      if (!current.ok || current.value === null) throw new Error("setup");
      if (current.value.status !== "signed") throw new Error("setup");
      const { releaseId, status, ...resent } = current.value;
      void releaseId;
      void status;
      await repositories.signatureRequests.put({
        ...resent,
        status: "pending",
        tokenHash: "resent",
      });
      throw new Error("x");
    });
    expect(await signRelease(bob.token, signing(), context())).toEqual({
      ok: false,
      error: { code: "unavailable" },
    });
    expect(await readSigningPage(bob.token, context())).toEqual({
      ok: false,
      error: { code: "closed" },
    });
  });

  it("F-15 AC-023 tells the studio the signer's name and role, never the choice or the address", async () => {
    const { sendEmail, context, bob } = await setup();
    await signRelease(
      bob.token,
      signing({ choice: "full_promotion" }),
      context(),
    );
    expect(sendEmail).toHaveBeenCalledTimes(1);
    const [input] = sendEmail.mock.calls[0] ?? [];
    expect(input).toMatchObject({
      key: "release-signed-notice",
      data: { signerName: "Bob Lee", clientName: "Ann Lee", petName: "Rex" },
    });
    expect(JSON.stringify(input)).not.toMatch(/full_promotion|bob@x/);
  });

  it("F-15 AC-023 still thanks the adult when the notice or the queue fails", async () => {
    const { queue, sendEmail, context, bob } = await setup();
    sendEmail.mockRejectedValueOnce(new Error("down"));
    queue.failWith = "unavailable";
    expect((await signRelease(bob.token, signing(), context())).ok).toBe(true);
  });

  it("F-15 AC-041 logs nothing and returns no value of the input or the token", async () => {
    const { context, bob } = await setup();
    const spies = (["log", "info", "warn", "error", "debug"] as const).map(
      (name) => vi.spyOn(console, name).mockImplementation(() => undefined),
    );
    const results = [
      await readSigningPage(bob.token, context()),
      await signRelease(
        bob.token,
        signing({ consent: false, fullName: "Zed Secret" }),
        context(),
      ),
      await signRelease(bob.token, signing({ partnerName: "x" }), context()),
      await signRelease(bob.token, signing(), context()),
      await signRelease(bob.token, signing(), context()),
    ];
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    const errors = JSON.stringify(
      results.map((result) => (result.ok ? null : result.error)),
    );
    expect(errors).not.toContain(bob.token);
    expect(errors).not.toContain("Zed Secret");
  });
});
