import { createEmailService, createMemoryRepositories } from "../src/index";
import { describe, expect, it } from "vitest";
import { EMAIL_MESSAGES } from "@wcs/core";
import { readersOf, setup } from "./email-send-setup";

const CLIENT = "client@client.test";
const pdf = {
  name: "copy.pdf",
  contentType: "application/pdf",
  content: new Uint8Array([37, 80, 68, 70]),
};

const sample = (key: string) => {
  const found = EMAIL_MESSAGES.find((m) => m.key === key);
  if (found === undefined) throw new Error(key);
  return found.sample;
};

describe("F-09 AC-013 sending a message", () => {
  it("F-09 AC-013 sends a client message to the address from the studio email", async () => {
    const { service, sender, memory } = await setup();
    const studio = await memory.studioSettings.get();
    if (!studio.ok || studio.value === null) throw new Error("studio");
    const result = await service.sendEmail({
      key: "booking-received",
      language: "es",
      to: CLIENT,
      data: sample("booking-received"),
    });
    expect(result).toEqual({ ok: true });
    expect(sender.sent).toHaveLength(1);
    expect(sender.sent[0]).toMatchObject({
      to: CLIENT,
      from: studio.value.email,
      replyTo: studio.value.email,
    });
    expect(sender.sent[0]?.html).toContain('lang="es"');
  });

  it("F-09 AC-013 sends a studio message to the studio email and ignores `to`", async () => {
    const { service, sender, memory } = await setup();
    const studio = await memory.studioSettings.get();
    if (!studio.ok || studio.value === null) throw new Error("studio");
    const result = await service.sendEmail({
      key: "new-booking-request",
      language: "es",
      to: "other@elsewhere.test",
      data: sample("new-booking-request"),
    });
    expect(result).toEqual({ ok: true });
    expect(sender.sent[0]?.to).toBe(studio.value.email);
    expect(sender.sent[0]?.html).toContain('lang="en"');
  });
});

describe("F-09 AC-015 reasons", () => {
  const data = sample("booking-received");
  const base = { key: "booking-received", language: "en", to: CLIENT, data };

  it("F-09 AC-015 missing, unknown and invalid data", async () => {
    const { service, sender } = await setup();
    expect(await service.sendEmail({ ...base, data: {} })).toEqual({
      ok: false,
      reason: "missing_data",
    });
    expect(
      await service.sendEmail({ ...base, data: { ...data, extra: "x" } }),
    ).toEqual({ ok: false, reason: "unknown_data" });
    const link = sample("booking-approved");
    expect(
      await service.sendEmail({
        key: "booking-approved",
        language: "en",
        to: CLIENT,
        data: { ...link, paymentLink: "http://insecure.test" },
      }),
    ).toEqual({ ok: false, reason: "invalid_data" });
    expect(sender.attempts).toBe(0);
  });

  it("F-09 AC-015 a key outside the catalog or a template not stored is template_unavailable", async () => {
    const { service } = await setup();
    expect(await service.sendEmail({ ...base, key: "nope", data: {} })).toEqual(
      { ok: false, reason: "template_unavailable" },
    );
    const empty = createEmailService({
      ...readersOf(createMemoryRepositories()),
      log: () => undefined,
    });
    expect(await empty.sendEmail(base)).toEqual({
      ok: false,
      reason: "template_unavailable",
    });
  });

  it("F-09 AC-015 a failing read is template_unavailable", async () => {
    const { service } = await setup({
      wrap: (r) => ({
        ...r,
        emailTemplates: {
          ...r.emailTemplates,
          get: () => Promise.reject(new Error("down")),
        },
      }),
    });
    expect(await service.sendEmail(base)).toEqual({
      ok: false,
      reason: "template_unavailable",
    });
  });

  it("F-09 AC-015 a stored template without the language text is template_invalid", async () => {
    const { service } = await setup({
      wrap: (r) => ({
        ...r,
        emailTemplates: {
          ...r.emailTemplates,
          get: async (key) => {
            const found = await r.emailTemplates.get(key);
            if (!found.ok || found.value === null) return found;
            return {
              ok: true,
              value: { ...found.value, body: { en: undefined } },
            } as never;
          },
        },
      }),
    });
    expect(await service.sendEmail(base)).toEqual({
      ok: false,
      reason: "template_invalid",
    });
  });

  it("F-09 AC-015 an empty or missing EMAIL_CONNECTION is not_configured", async () => {
    for (const connection of [undefined, "", "  "]) {
      const { service, sender } = await setup({ connection });
      expect(await service.sendEmail(base)).toEqual({
        ok: false,
        reason: "not_configured",
      });
      expect(sender.attempts).toBe(0);
    }
  });

  it("F-09 AC-015 a throw while creating the sender is not_configured", async () => {
    const { service } = await setup({
      createSender: () => {
        throw new Error("bad connection string secret-value");
      },
    });
    expect(await service.sendEmail(base)).toEqual({
      ok: false,
      reason: "not_configured",
    });
  });

  it("F-09 AC-015 a sender that throws is unavailable and never escapes", async () => {
    const { service } = await setup({
      createSender: () => ({
        send: () => Promise.reject(new Error("boom")),
      }),
    });
    expect(await service.sendEmail(base)).toEqual({
      ok: false,
      reason: "unavailable",
    });
  });
});

describe("F-09 AC-016 retry", () => {
  const input = {
    key: "booking-received",
    language: "en",
    to: CLIENT,
    data: sample("booking-received"),
  };

  it("F-09 AC-016 a transient error is retried once after the clock wait", async () => {
    const { service, sender, waits } = await setup();
    sender.failNext("transient");
    expect(await service.sendEmail(input)).toEqual({ ok: true });
    expect(sender.attempts).toBe(2);
    expect(waits).toHaveLength(1);
  });

  it("F-09 AC-016 two transient errors are unavailable after two attempts", async () => {
    const { service, sender, waits } = await setup();
    sender.failNext("transient", "transient", "transient");
    expect(await service.sendEmail(input)).toEqual({
      ok: false,
      reason: "unavailable",
    });
    expect(sender.attempts).toBe(2);
    expect(waits).toHaveLength(1);
  });

  it("F-09 AC-016 a permanent error is rejected at once with no retry", async () => {
    const { service, sender, waits } = await setup();
    sender.failNext("rejected");
    expect(await service.sendEmail(input)).toEqual({
      ok: false,
      reason: "rejected",
    });
    expect(sender.attempts).toBe(1);
    expect(waits).toHaveLength(0);
  });

  it("F-09 AC-016 a rejection on the retry is rejected", async () => {
    const { service, sender } = await setup();
    sender.failNext("transient", "rejected");
    expect(await service.sendEmail(input)).toEqual({
      ok: false,
      reason: "rejected",
    });
    expect(sender.attempts).toBe(2);
  });
});

describe("F-09 AC-017 attachments", () => {
  const release = {
    key: "release-copy",
    language: "en",
    to: CLIENT,
    data: sample("release-copy"),
  };

  it("F-09 AC-017 release-copy carries a small PDF", async () => {
    const { service, sender } = await setup();
    expect(await service.sendEmail({ ...release, attachments: [pdf] })).toEqual(
      { ok: true },
    );
    expect(sender.sent[0]?.attachments).toEqual([pdf]);
  });

  it.each([
    [
      "another message",
      { ...release, key: "booking-received", data: sample("booking-received") },
      [pdf],
    ],
    ["a non-PDF type", release, [{ ...pdf, contentType: "image/png" }]],
    [
      "more than 10 MB in all",
      release,
      [
        { ...pdf, content: new Uint8Array(6 * 1024 * 1024) },
        { ...pdf, content: new Uint8Array(5 * 1024 * 1024) },
      ],
    ],
  ])(
    "F-09 AC-017 %s is attachment_not_allowed and nothing is sent",
    async (_n, input, attachments) => {
      const { service, sender } = await setup();
      expect(await service.sendEmail({ ...input, attachments })).toEqual({
        ok: false,
        reason: "attachment_not_allowed",
      });
      expect(sender.attempts).toBe(0);
    },
  );

  it("F-09 AC-017 exactly 10 MB is accepted", async () => {
    const { service } = await setup();
    const big = { ...pdf, content: new Uint8Array(10 * 1024 * 1024) };
    expect(await service.sendEmail({ ...release, attachments: [big] })).toEqual(
      { ok: true },
    );
  });
});

describe("F-09 AC-019 the recipient address", () => {
  it.each([
    [""],
    ["not-an-address"],
    ["a@b.test\nbcc: x@y.test"],
    ["a@b.test, c@d.test"],
    ["a@b.test;c@d.test"],
    ["a b@c.test"],
  ])(
    "F-09 AC-019 %j is invalid_data and the port is not called",
    async (to) => {
      const { service, sender } = await setup();
      expect(
        await service.sendEmail({
          key: "booking-received",
          language: "en",
          to,
          data: sample("booking-received"),
        }),
      ).toEqual({ ok: false, reason: "invalid_data" });
      expect(sender.attempts).toBe(0);
    },
  );

  it("F-09 AC-019 a missing address is invalid_data", async () => {
    const { service } = await setup();
    expect(
      await service.sendEmail({
        key: "booking-received",
        language: "en",
        data: sample("booking-received"),
      }),
    ).toEqual({ ok: false, reason: "invalid_data" });
  });
});
