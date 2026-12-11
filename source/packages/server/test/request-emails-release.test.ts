import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_PRICING_SETTINGS,
  LAUNCH_SERVICES,
  PRICING_SETTINGS_ID,
  type Service,
} from "@wcs/core";
import {
  createInMemoryReleaseCopyQueue,
  createRequestGuard,
  requestSession,
  sendRequestEmails,
  type AdultSigningLink,
  type SessionReceipt,
} from "../src/index";
import type { ReleaseChoice } from "@wcs/core";
import { setup } from "./email-send-setup";
import { publishReleaseTexts } from "./release-setup";

const [, , standard] = LAUNCH_SERVICES as [Service, Service, Service];
const now = new Date("2026-12-03T18:00:00Z");
const at = now.toISOString();

const body = (language: "en" | "es" = "en") => ({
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

async function run(
  language: "en" | "es" = "en",
  options: Parameters<typeof setup>[0] = {},
) {
  const world = await setup(options);
  const { memory, service } = world;
  await memory.services.put({ ...standard, type: "service", updatedAt: at });
  await memory.pricingSettings.put({
    ...DEFAULT_PRICING_SETTINGS,
    id: PRICING_SETTINGS_ID,
    type: "pricingSettings",
    updatedAt: at,
  });
  await publishReleaseTexts(memory);
  let n = 0;
  let adultsSeen: readonly AdultSigningLink[] = [];
  const result = await requestSession(body(language), {
    repositories: memory,
    guard: createRequestGuard<SessionReceipt>(() => now),
    queue: createInMemoryReleaseCopyQueue(),
    address: "203.0.113.9",
    now,
    newId: () => `id-${++n}`,
    onStored: async (booking, adults, choice: ReleaseChoice) => {
      adultsSeen = adults;
      await sendRequestEmails(
        booking,
        [standard],
        { email: service, repositories: memory },
        { choice, adults },
      );
    },
  });
  return { ...world, result, adultsSeen };
}

describe("F-15 request emails to the other adults", () => {
  it("F-15 AC-015 sends each adult the signing link with the token, in English", async () => {
    const { sender, adultsSeen, result } = await run();
    expect(result.ok).toBe(true);
    const mails = sender.sent.filter((m) =>
      ["bob@x.com", "cy@x.com"].includes(m.to),
    );
    expect(mails).toHaveLength(2);
    for (const [index, mail] of mails.entries()) {
      const token = adultsSeen[index]?.token ?? "missing";
      expect(mail.text).toContain(`Hello ${index === 0 ? "Bob" : "Cy"} Lee,`);
      expect(mail.text).toContain("Ann Lee booked");
      expect(mail.text).toContain("Rex");
      expect(mail.text).toMatch(
        new RegExp(`https://[^\\s/]+/release/${token}`),
      );
      expect(mail.text).not.toContain("/es/release/");
    }
    expect(new Set(adultsSeen.map((a) => a.token)).size).toBe(2);
  });

  it("F-15 AC-015 writes the email and the link in Spanish for a Spanish request", async () => {
    const { sender, adultsSeen } = await run("es");
    const mail = sender.sent.find((m) => m.to === "bob@x.com");
    expect(mail?.text).toContain("Hola Bob Lee");
    expect(mail?.text).toContain(`/es/release/${adultsSeen[0]?.token}`);
  });

  it("F-15 AC-016 keeps the booking and the signature requests when the adults' sends fail", async () => {
    const { memory, result, sender } = await run("en", {
      createSender: () => ({
        send: async (message) =>
          message.to === "bob@x.com" || message.to === "cy@x.com"
            ? { ok: false, kind: "rejected" }
            : { ok: true },
      }),
    });
    expect(result).toEqual({ ok: true, value: { bookingId: "id-1" } });
    expect(sender.sent).toEqual([]);
    expect(await memory.bookings.get("id-1")).toMatchObject({ ok: true });
    const stored = await memory.signatureRequests.listByBooking("id-1");
    expect(stored.ok && stored.value).toHaveLength(2);
  });

  it("F-15 AC-016 still sends the receipt when the signing links cannot be sent", async () => {
    const { service, memory } = await setup();
    const sendEmail = vi.fn(async (input: { key: string }) =>
      input.key === "release-signing-request"
        ? Promise.reject(new Error("down"))
        : service.sendEmail(input as Parameters<typeof service.sendEmail>[0]),
    );
    await expect(
      sendRequestEmails(
        {
          id: "b1",
          type: "booking",
          client: { name: "Ann Lee", email: "ann@x.com", phone: "1" },
          pets: [{ name: "Rex", breed: "x", age: "3" }],
          serviceId: standard.id,
          language: "en",
          status: "requested",
        } as never,
        [standard],
        { email: { sendEmail }, repositories: memory },
        {
          choice: "private",
          adults: [
            {
              request: { adult: { name: "Bob", email: "bob@x.com" } },
              token: "tok",
            } as never,
          ],
        },
      ),
    ).resolves.toBeUndefined();
    expect(sendEmail.mock.calls.map(([i]) => i.key)).toContain(
      "booking-received",
    );
  });

  it("F-15 AC-017 the receipt data carries the release summary and the number of adults", async () => {
    const { memory } = await setup();
    const sendEmail = vi.fn((input: { key: string; data: object }) =>
      Promise.resolve({ ok: Boolean(input) }),
    );
    const booking = {
      id: "b1",
      type: "booking",
      client: { name: "Ann Lee", email: "ann@x.com", phone: "1" },
      pets: [{ name: "Rex", breed: "x", age: "3" }],
      serviceId: standard.id,
      language: "es",
      status: "requested",
    } as never;
    await sendRequestEmails(
      booking,
      [standard],
      { email: { sendEmail } as never, repositories: memory },
      { choice: "pet_only", adults: [] },
    );
    const receipt = sendEmail.mock.calls
      .map(([input]) => input)
      .find((input) => input.key === "booking-received");
    expect(receipt?.data).toMatchObject({
      releaseSummary: "Solo fotos de su mascota",
      adultsCount: "0",
    });
  });

  it("F-15 AC-041 nothing personal or secret is logged in the whole flow", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map(
      (m) => vi.spyOn(console, m).mockImplementation(() => undefined),
    );
    try {
      const { logs, adultsSeen } = await run("en", {
        createSender: () => ({
          send: async () => ({ ok: false, kind: "rejected" }),
        }),
      });
      const logged = JSON.stringify([
        ...spies.flatMap((s) => s.mock.calls),
        logs,
      ]);
      const secrets = [
        "Ann Lee",
        "ann@x.com",
        "Bob Lee",
        "bob@x.com",
        "cy@x.com",
        "Mia",
        "Rex",
        "pet_only",
        ...adultsSeen.map((a) => a.token),
      ];
      expect(adultsSeen).toHaveLength(2);
      for (const secret of secrets) expect(logged).not.toContain(secret);
    } finally {
      vi.restoreAllMocks();
    }
  });
});
