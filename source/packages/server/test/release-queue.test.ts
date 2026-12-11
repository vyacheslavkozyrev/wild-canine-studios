import { describe, expect, it } from "vitest";
import {
  createAzureReleaseCopyQueue,
  createInMemoryReleaseCopyQueue,
  createReleaseCopyQueue,
  parseReleaseCopyMessage,
  releaseCopyMessage,
  type QueueSendPort,
} from "../src/release/queue";

function fakePort(fail?: "create" | "send") {
  const sent: string[] = [];
  let created = 0;
  const port: QueueSendPort = {
    async createIfNotExists() {
      created += 1;
      if (fail === "create") throw new Error("ana@example.com key=SECRET");
    },
    async sendMessage(text) {
      if (fail === "send") throw new Error("ana@example.com key=SECRET");
      sent.push(text);
    },
  };
  return { port, sent, created: () => created };
}

describe("release copy queue", () => {
  it("F-15 AC-024 the message names the release id only", async () => {
    const queue = createInMemoryReleaseCopyQueue();
    expect(await queue.enqueue("rel-1")).toEqual({ ok: true });
    expect(queue.messages).toEqual(['{"releaseId":"rel-1"}']);
    expect(parseReleaseCopyMessage(queue.messages[0] as string)).toBe("rel-1");
  });

  it.each([
    "not json",
    "null",
    "[]",
    '{"releaseId":""}',
    '{"releaseId":3}',
    '{"releaseId":"r","name":"Ana"}',
  ])(
    "F-15 AC-024 a message that is not a release id is refused: %s",
    (text) => {
      expect(parseReleaseCopyMessage(text)).toBeNull();
    },
  );

  it("F-15 AC-024 the Azure adapter sends the message base64-encoded", async () => {
    const { port, sent, created } = fakePort();
    const queue = createAzureReleaseCopyQueue(port, { createIfMissing: true });
    expect(await queue.enqueue("rel-2")).toEqual({ ok: true });
    expect(created()).toBe(1);
    expect(Buffer.from(sent[0] as string, "base64").toString("utf8")).toBe(
      releaseCopyMessage("rel-2"),
    );
  });

  it("F-15 AC-024 a managed-identity queue is not created on send", async () => {
    const { port, created } = fakePort();
    const queue = createAzureReleaseCopyQueue(port, { createIfMissing: false });
    await queue.enqueue("rel-3");
    expect(created()).toBe(0);
  });

  it.each(["create", "send"] as const)(
    "F-15 AC-041 a failed %s answers unavailable with no detail",
    async (step) => {
      const { port } = fakePort(step);
      const queue = createAzureReleaseCopyQueue(port, {
        createIfMissing: true,
      });
      const result = await queue.enqueue("rel-4");
      expect(result).toEqual({ ok: false, reason: "unavailable" });
      expect(JSON.stringify(result)).not.toMatch(/ana@|SECRET/);
    },
  );

  it("F-15 AC-024 the fake can fail like the real queue", async () => {
    const queue = createInMemoryReleaseCopyQueue();
    queue.failWith = "unavailable";
    expect(await queue.enqueue("rel-5")).toEqual({
      ok: false,
      reason: "unavailable",
    });
    expect(queue.messages).toEqual([]);
  });

  it.each([
    {},
    { RELEASE_QUEUE_CONNECTION: "  ", RELEASE_QUEUE_ENDPOINT: "" },
    { RELEASE_QUEUE_ENDPOINT: "not a url" },
    { RELEASE_QUEUE_CONNECTION: "garbage" },
  ])(
    "F-15 AC-024 without a usable setting the queue answers not_configured: %j",
    async (env) => {
      const queue = createReleaseCopyQueue(env);
      expect(await queue.enqueue("rel-6")).toEqual({
        ok: false,
        reason: "not_configured",
      });
    },
  );

  it("F-15 AC-024 a connection string builds a queue without contacting it", () => {
    const queue = createReleaseCopyQueue({
      RELEASE_QUEUE_CONNECTION: "UseDevelopmentStorage=true",
    });
    expect(typeof queue.enqueue).toBe("function");
  });
});
