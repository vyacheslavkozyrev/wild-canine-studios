import { describe, expect, it } from "vitest";
import {
  classifyAcsError,
  createAcsEmailSender,
  createMemoryEmailSender,
} from "../src";
import type {
  AcsEmailClient,
  EmailSender,
  EmailSendErrorKind,
  OutgoingEmail,
} from "../src";

const email: OutgoingEmail = {
  from: "info@studio.test",
  replyTo: "info@studio.test",
  to: "client@client.test",
  subject: "Subject line",
  html: "<p>Hello</p>",
  text: "Hello",
  attachments: [
    {
      name: "copy.pdf",
      contentType: "application/pdf",
      content: new Uint8Array([1, 2, 3]),
    },
  ],
};

interface Harness {
  readonly sender: EmailSender;
  /** Messages the underlying service or fake received. */
  received(): number;
  failNext(...kinds: EmailSendErrorKind[]): void;
}

function memoryHarness(): Harness {
  const sender = createMemoryEmailSender();
  return {
    sender,
    received: () => sender.sent.length,
    failNext: (...kinds) => sender.failNext(...kinds),
  };
}

function acsHarness(): Harness {
  const queue: (EmailSendErrorKind | "failed-status")[] = [];
  let received = 0;
  const client: AcsEmailClient = {
    beginSend() {
      const next = queue.shift();
      if (next === "transient") {
        return Promise.reject(
          Object.assign(new Error("boom"), { statusCode: 503 }),
        );
      }
      if (next === "rejected") {
        return Promise.reject(
          Object.assign(new Error("boom"), { statusCode: 400 }),
        );
      }
      received += 1;
      return Promise.resolve({
        pollUntilDone: () =>
          Promise.resolve({
            status: next === "failed-status" ? "Failed" : "Succeeded",
          }),
      });
    },
  };
  return {
    sender: createAcsEmailSender(client),
    received: () => received,
    failNext: (...kinds) => queue.push(...kinds),
  };
}

describe.each([
  ["memory fake", memoryHarness],
  ["Communication Services (SDK faked)", acsHarness],
])("F-09 AC-014 sender contract: %s", (_name, make) => {
  it("F-09 AC-014 accepts one email and reports ok", async () => {
    const h = make();
    expect(await h.sender.send(email)).toEqual({ ok: true });
    expect(h.received()).toBe(1);
  });

  it("F-09 AC-014 reports a permanent failure as rejected, without throwing", async () => {
    const h = make();
    h.failNext("rejected");
    expect(await h.sender.send(email)).toEqual({ ok: false, kind: "rejected" });
    expect(h.received()).toBe(0);
  });

  it("F-09 AC-014 reports a temporary failure as transient, without throwing", async () => {
    const h = make();
    h.failNext("transient");
    expect(await h.sender.send(email)).toEqual({
      ok: false,
      kind: "transient",
    });
    expect(await h.sender.send(email)).toEqual({ ok: true });
  });
});

describe("F-09 AC-014 memory sender", () => {
  it("F-09 AC-014 records recipient, subject, html, text and attachments", async () => {
    const sender = createMemoryEmailSender();
    await sender.send(email);
    expect(sender.sent).toEqual([email]);
    expect(sender.attempts).toBe(1);
  });

  it("F-09 AC-014 counts a failed attempt and records nothing for it", async () => {
    const sender = createMemoryEmailSender();
    sender.failNext("transient");
    await sender.send(email);
    expect(sender.attempts).toBe(1);
    expect(sender.sent).toEqual([]);
  });
});

describe("F-09 AC-014 Communication Services sender", () => {
  it("F-09 AC-014 sends the HTML and plain-text parts, reply-to and base64 attachment through the poller", async () => {
    const messages: Parameters<AcsEmailClient["beginSend"]>[0][] = [];
    const sender = createAcsEmailSender({
      beginSend(message) {
        messages.push(message);
        return Promise.resolve({
          pollUntilDone: () => Promise.resolve({ status: "Succeeded" }),
        });
      },
    });
    await sender.send(email);
    expect(messages).toEqual([
      {
        senderAddress: "info@studio.test",
        replyTo: [{ address: "info@studio.test" }],
        recipients: { to: [{ address: "client@client.test" }] },
        content: {
          subject: "Subject line",
          html: "<p>Hello</p>",
          plainText: "Hello",
        },
        attachments: [
          {
            name: "copy.pdf",
            contentType: "application/pdf",
            contentInBase64: "AQID",
          },
        ],
      },
    ]);
  });

  it("F-09 AC-014 a finished operation that did not succeed is rejected", async () => {
    const sender = createAcsEmailSender({
      beginSend: () =>
        Promise.resolve({
          pollUntilDone: () => Promise.resolve({ status: "Failed" }),
        }),
    });
    expect(await sender.send(email)).toEqual({ ok: false, kind: "rejected" });
  });

  it("F-09 AC-014 a failure from polling is classified", async () => {
    const sender = createAcsEmailSender({
      beginSend: () =>
        Promise.resolve({
          pollUntilDone: () => Promise.reject(new Error("socket hang up")),
        }),
    });
    expect(await sender.send(email)).toEqual({ ok: false, kind: "transient" });
  });

  it.each([
    [undefined, "transient"],
    [408, "transient"],
    [429, "transient"],
    [500, "transient"],
    [503, "transient"],
    [400, "rejected"],
    [401, "rejected"],
    [404, "rejected"],
  ] as const)("F-09 AC-014 status %s is %s", (statusCode, kind) => {
    expect(classifyAcsError({ statusCode })).toBe(kind);
  });

  it("F-09 AC-014 a value that is not an error object is transient", () => {
    expect(classifyAcsError("text")).toBe("transient");
    expect(classifyAcsError(null)).toBe("transient");
  });

  it("F-09 AC-014 the failure carries only a kind, not the SDK message", async () => {
    const sender = createAcsEmailSender({
      beginSend: () =>
        Promise.reject(
          Object.assign(new Error("bad address client@client.test"), {
            statusCode: 400,
          }),
        ),
    });
    const outcome = await sender.send(email);
    expect(JSON.stringify(outcome)).not.toContain("client@client.test");
  });
});
