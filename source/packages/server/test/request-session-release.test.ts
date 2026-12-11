import { describe, expect, it, vi } from "vitest";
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
  requestSession,
  type Repositories,
  type SessionReceipt,
} from "../src/index";
import { publishReleaseTexts } from "./release-setup";

const [, , standard] = LAUNCH_SERVICES as [Service, Service, Service];
const now = new Date("2026-12-03T18:00:00Z");
const at = now.toISOString();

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
  await publishReleaseTexts(repositories);
  const queue = createInMemoryReleaseCopyQueue();
  const guard = createRequestGuard<SessionReceipt>(() => now);
  let n = 0;
  const context = (repos: Repositories = repositories) => ({
    repositories: repos,
    guard,
    queue,
    address: "203.0.113.9",
    now,
    newId: () => `id-${++n}`,
  });
  return { repositories, queue, guard, context };
}

const valid = (extra: object = {}) => ({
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
  otherAdults: [],
  ...extra,
});

const withAdults = () =>
  valid({
    childrenFirstNames: ["Mia"],
    otherAdults: [
      { name: "Bob Lee", email: "bob@x.com" },
      { name: "Cy Lee", email: "cy@x.com" },
    ],
  });

describe("requestSession with the release", () => {
  it("F-15 AC-011 stores the client's release from the server's clock and the published versions", async () => {
    const { repositories, context } = await setup();
    const result = await requestSession(
      valid({ signedAt: "2020-01-01T00:00:00Z" }),
      context(),
    );
    expect(result).toMatchObject({
      ok: false,
      error: { code: "unknown_field" },
    });

    const ok = await requestSession(valid(), context());
    expect(ok.ok).toBe(true);
    const listed = await repositories.releases.listByBooking("id-1");
    expect(listed).toMatchObject({
      ok: true,
      value: [
        {
          bookingId: "id-1",
          signer: { name: "Ann Lee", email: "ann@x.com", role: "client" },
          choice: "pet_only",
          rulesAccepted: true,
          signedAt: at,
          textVersion: "v0.1",
          rulesTextVersion: "v0.1",
        },
      ],
    });
  });

  it("F-15 AC-012 refuses a request without the release section and stores nothing", async () => {
    const { repositories, queue, context } = await setup();
    const without = Object.fromEntries(
      Object.entries(valid()).filter(([key]) => key !== "release"),
    );
    const result = await requestSession(without, context());
    expect(result.ok).toBe(false);
    expect(await repositories.bookings.list()).toEqual({ ok: true, value: [] });
    expect(queue.messages).toEqual([]);
  });

  it("F-15 AC-014 stores one pending signature request per adult with only the token hash", async () => {
    const { repositories, context } = await setup();
    const onStored = vi.fn();
    const result = await requestSession(withAdults(), {
      ...context(),
      onStored,
    });
    expect(result.ok).toBe(true);
    const booking = await repositories.bookings.get("id-1");
    expect(booking).toMatchObject({
      ok: true,
      value: {
        childrenFirstNames: ["Mia"],
        otherAdults: [{ name: "Bob Lee" }, { name: "Cy Lee" }],
      },
    });
    const requests = await repositories.signatureRequests.listByBooking("id-1");
    if (!requests.ok) throw new Error("unavailable");
    expect(requests.value.map((r) => [r.adult.email, r.status])).toEqual([
      ["bob@x.com", "pending"],
      ["cy@x.com", "pending"],
    ]);
    const release = await repositories.releases.listByBooking("id-1");
    expect(release).toMatchObject({
      ok: true,
      value: [{ signer: { role: "parent_or_guardian" } }],
    });
    const [, adults] = onStored.mock.calls[0] as [unknown, { token: string }[]];
    expect(adults).toHaveLength(2);
    for (const [index, link] of adults.entries()) {
      expect(requests.value[index]?.tokenHash).toBe(
        hashSigningToken(link.token),
      );
      expect(JSON.stringify(requests.value)).not.toContain(link.token);
    }
    expect(new Set(adults.map((a) => a.token)).size).toBe(2);
  });

  it("F-15 AC-024 puts one message naming the release id on the queue", async () => {
    const { queue, context } = await setup();
    await requestSession(withAdults(), context());
    expect(queue.messages).toEqual([JSON.stringify({ releaseId: "id-2" })]);
  });

  it.each(["not_configured", "unavailable"] as const)(
    "F-15 AC-024 stores the release and succeeds when the queue answers %s",
    async (reason) => {
      const { repositories, queue, context } = await setup();
      queue.failWith = reason;
      const result = await requestSession(valid(), context());
      expect(result.ok).toBe(true);
      const release = await repositories.releases.get("id-2");
      expect(release).toMatchObject({ ok: true, value: { id: "id-2" } });
      expect(queue.messages).toEqual([]);
    },
  );

  it("F-15 AC-024 succeeds when the queue throws", async () => {
    const { queue, context } = await setup();
    queue.enqueue = async () => {
      throw new Error("down");
    };
    expect((await requestSession(valid(), context())).ok).toBe(true);
  });

  it.each([
    ["rules", valid({ rulesTextVersion: "v0.0" })],
    [
      "release",
      valid({
        release: {
          choice: "pet_only",
          partnerSharing: { share: false },
          releaseTextVersion: "v0.0",
        },
      }),
    ],
  ])(
    "F-15 AC-004 refuses a stale %s version with text_changed and stores nothing",
    async (_name, request) => {
      const { repositories, queue, context } = await setup();
      const result = await requestSession(request, context());
      expect(result).toEqual({ ok: false, error: { code: "text_changed" } });
      expect(await repositories.bookings.list()).toEqual({
        ok: true,
        value: [],
      });
      expect(await repositories.releases.listByBooking("id-1")).toEqual({
        ok: true,
        value: [],
      });
      expect(queue.messages).toEqual([]);
    },
  );

  it("F-15 AC-004 is unavailable when no text is published", async () => {
    const { context } = await setup();
    const empty = createMemoryRepositories();
    expect(await requestSession(valid(), context(empty))).toEqual({
      ok: false,
      error: { code: "unavailable" },
    });
  });

  const failing = (
    repositories: Repositories,
    which: "releases" | "signatureRequests" | "bookings",
    after = 0,
  ): Repositories => {
    let calls = 0;
    const repository = repositories[which];
    return {
      ...repositories,
      [which]: {
        ...repository,
        put: async (document: never) => {
          if (calls++ >= after) throw new Error("down");
          return (repository.put as (d: never) => Promise<unknown>)(document);
        },
      },
    } as Repositories;
  };

  it.each([
    ["the release", "releases", 0],
    ["the first adult's request", "signatureRequests", 0],
    ["the second adult's request", "signatureRequests", 1],
  ] as const)(
    "F-15 AC-039 removes the booking and the stored records when %s fails",
    async (_name, which, after) => {
      const { repositories, queue, context } = await setup();
      const result = await requestSession(
        withAdults(),
        context(failing(repositories, which, after)),
      );
      expect(result).toEqual({ ok: false, error: { code: "unavailable" } });
      expect(await repositories.bookings.list()).toEqual({
        ok: true,
        value: [],
      });
      expect(await repositories.releases.listByBooking("id-1")).toEqual({
        ok: true,
        value: [],
      });
      expect(
        await repositories.signatureRequests.listByBooking("id-1"),
      ).toEqual({
        ok: true,
        value: [],
      });
      expect(queue.messages).toEqual([]);
    },
  );

  it("F-15 AC-039 answers unavailable and tries every delete when a rollback delete throws", async () => {
    const { repositories, context } = await setup();
    const base = failing(repositories, "signatureRequests", 1);
    const deleted: string[] = [];
    const broken = {
      ...base,
      signatureRequests: {
        ...base.signatureRequests,
        delete: async (id: string) => {
          deleted.push(id);
          throw new Error("down");
        },
      },
      bookings: {
        ...base.bookings,
        delete: async () => {
          throw new Error("down");
        },
      },
    } as Repositories;
    const result = await requestSession(withAdults(), context(broken));
    expect(result).toEqual({ ok: false, error: { code: "unavailable" } });
    expect(deleted).toHaveLength(2);
    expect(await repositories.releases.listByBooking("id-1")).toEqual({
      ok: true,
      value: [],
    });
  });

  it("F-15 AC-039 answers unavailable when a put is refused rather than thrown", async () => {
    const { repositories, context } = await setup();
    const refused = {
      ...repositories,
      releases: {
        ...repositories.releases,
        put: async () => ({ ok: false, error: { code: "unavailable" } }),
      },
    } as unknown as Repositories;
    const result = await requestSession(valid(), context(refused));
    expect(result).toEqual({ ok: false, error: { code: "unavailable" } });
    expect(await repositories.bookings.list()).toEqual({ ok: true, value: [] });
  });

  it("F-15 AC-040 an identical request returns the same receipt with no second record or message", async () => {
    const { repositories, queue, context } = await setup();
    const first = await requestSession(withAdults(), context());
    const second = await requestSession(withAdults(), context());
    expect(second).toEqual(first);
    expect(await repositories.bookings.list()).toMatchObject({
      value: [{ id: "id-1" }],
    });
    const releases = await repositories.releases.listByBooking("id-1");
    expect(releases).toMatchObject({ value: [{ id: "id-2" }] });
    expect(queue.messages).toHaveLength(1);
  });

  it("F-15 AC-040 the honeypot stores and enqueues nothing", async () => {
    const { repositories, queue, context } = await setup();
    const result = await requestSession(valid({ website: "x" }), context());
    expect(result.ok).toBe(true);
    expect(await repositories.bookings.list()).toEqual({ ok: true, value: [] });
    expect(queue.messages).toEqual([]);
  });
});
