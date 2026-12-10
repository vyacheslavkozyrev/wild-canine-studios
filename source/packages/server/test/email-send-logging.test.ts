import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createEmailService,
  createMemoryEmailSender,
  createMemoryRepositories,
} from "../src/index";
import { seedContent } from "../src/seed/seed";
import { readersOf, setup } from "./email-send-setup";

const SECRETS = [
  "Zelda Quimby",
  "zelda.quimby@secret-mail.test",
  "Mr Waffles",
  "https://secret-host.test/token-9f8e7d",
  "endpoint=https://secret-conn.test;accesskey=KEY123",
  "private-file-name.pdf",
  "Secret Park Lane",
];

const data = {
  clientName: SECRETS[0] as string,
  petName: SECRETS[2] as string,
  preferredDates: SECRETS[6] as string,
};
const base = {
  key: "booking-received",
  language: "es",
  to: SECRETS[1] as string,
  data,
};
const pdf = {
  name: SECRETS[5] as string,
  contentType: "application/pdf",
  content: new Uint8Array([1]),
};

const spies = () =>
  (["log", "info", "warn", "error", "debug"] as const).map((m) =>
    vi.spyOn(console, m).mockImplementation(() => undefined),
  );

afterEach(() => vi.restoreAllMocks());

function expectClean(text: string) {
  for (const secret of SECRETS) expect(text).not.toContain(secret);
}

describe("F-09 AC-018 the log line and the result hold no personal data", () => {
  const cases: [
    string,
    () => Promise<{ result: unknown; entries: unknown[] }>,
  ][] = [
    [
      "sent",
      async () => {
        const { service, logs } = await setup();
        const result = await service.sendEmail({
          ...base,
          data,
        });
        return { result, entries: logs };
      },
    ],
    [
      "missing_data",
      async () => {
        const { service, logs } = await setup();
        const result = await service.sendEmail({ ...base, data: {} });
        return { result, entries: logs };
      },
    ],
    [
      "unknown_data",
      async () => {
        const { service, logs } = await setup();
        const result = await service.sendEmail({
          ...base,
          data: { ...data, [SECRETS[3] as string]: "x" },
        });
        return { result, entries: logs };
      },
    ],
    [
      "invalid_data",
      async () => {
        const { service, logs } = await setup();
        const result = await service.sendEmail({
          ...base,
          to: `${SECRETS[1]}, other@x.test`,
        });
        return { result, entries: logs };
      },
    ],
    [
      "template_unavailable",
      async () => {
        const logs: unknown[] = [];
        const service = createEmailService({
          ...readersOf(createMemoryRepositories()),
          log: (e) => logs.push(e),
        });
        return { result: await service.sendEmail(base), entries: logs };
      },
    ],
    [
      "template_invalid",
      async () => {
        const memory = createMemoryRepositories();
        await seedContent(memory, "2026-12-10T09:00:00.000Z");
        const logs: unknown[] = [];
        const service = createEmailService({
          ...readersOf({
            ...memory,
            emailTemplates: {
              ...memory.emailTemplates,
              get: async (key) => {
                const found = await memory.emailTemplates.get(key);
                if (!found.ok || found.value === null) return found;
                return {
                  ok: true,
                  value: { ...found.value, body: {} },
                } as never;
              },
            },
          }),
          connection: () => SECRETS[4],
          createSender: () => createMemoryEmailSender(),
          log: (e) => logs.push(e),
        });
        return { result: await service.sendEmail(base), entries: logs };
      },
    ],
    [
      "not_configured",
      async () => {
        const { service, logs } = await setup({ connection: "" });
        return { result: await service.sendEmail(base), entries: logs };
      },
    ],
    [
      "not_configured (sender creation throws)",
      async () => {
        const { service, logs } = await setup({
          createSender: () => {
            throw new Error(`bad ${SECRETS.join(" ")}`);
          },
        });
        return { result: await service.sendEmail(base), entries: logs };
      },
    ],
    [
      "rejected",
      async () => {
        const { service, sender, logs } = await setup();
        sender.failNext("rejected");
        return { result: await service.sendEmail(base), entries: logs };
      },
    ],
    [
      "unavailable",
      async () => {
        const { service, sender, logs } = await setup({
          createSender: () => ({
            send: () => Promise.reject(new Error(SECRETS.join(" "))),
          }),
        });
        void sender;
        return { result: await service.sendEmail(base), entries: logs };
      },
    ],
    [
      "attachment_not_allowed",
      async () => {
        const { service, logs } = await setup();
        const result = await service.sendEmail({
          ...base,
          attachments: [pdf],
        });
        return { result, entries: logs };
      },
    ],
  ];

  it.each(cases)(
    "F-09 AC-018 %s: one entry with key, language, outcome and error kind only",
    async (_name, run) => {
      const { result, entries } = await run();
      expect(entries).toHaveLength(1);
      expect(Object.keys(entries[0] as object).sort()).toEqual([
        "errorKind",
        "key",
        "language",
        "outcome",
      ]);
      expectClean(JSON.stringify(entries));
      expectClean(JSON.stringify(result));
    },
  );

  it("F-09 AC-018 the default log writes one line with no personal data on success and failure", async () => {
    const memory = createMemoryRepositories();
    await seedContent(memory, "2026-12-10T09:00:00.000Z");
    const spy = spies();
    const sender = createMemoryEmailSender();
    const service = createEmailService({
      ...readersOf(memory),
      connection: () => SECRETS[4],
      createSender: () => sender,
    });
    await service.sendEmail(base);
    sender.failNext("rejected");
    await service.sendEmail(base);
    await service.sendEmail({ ...base, key: SECRETS[3] as string });
    const lines = spy.flatMap((s) => s.mock.calls);
    expect(lines).toHaveLength(3);
    expect(lines[0]?.[0]).toBe(
      "email key=booking-received language=es outcome=sent error=none",
    );
    expect(lines[1]?.[0]).toContain("outcome=failed error=rejected");
    expectClean(JSON.stringify(lines));
  });
});
