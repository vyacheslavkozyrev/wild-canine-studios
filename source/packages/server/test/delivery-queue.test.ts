import { describe, expect, it } from "vitest";
import {
  createAzureDeliveryZipQueue,
  createDeliveryZipQueue,
  createInMemoryDeliveryZipQueue,
  deliveryZipMessage,
  parseDeliveryZipMessage,
} from "../src/delivery/queue";

describe("F-20 AC-012 the zip queue message", () => {
  it("F-20 AC-012 holds the booking id only and parses back", () => {
    const text = deliveryZipMessage("bk-1");
    expect(JSON.parse(text)).toEqual({ bookingId: "bk-1" });
    expect(parseDeliveryZipMessage(text)).toEqual({ bookingId: "bk-1" });
  });

  it.each([
    "nope",
    "[]",
    "{}",
    '{"bookingId":""}',
    '{"bookingId":1}',
    '{"bookingId":"a","fileName":"x.jpg"}',
  ])("F-20 AC-012 rejects the message %j", (text) => {
    expect(parseDeliveryZipMessage(text)).toBeNull();
  });

  it("F-20 AC-012 the in-memory queue records a message and can fail", async () => {
    const queue = createInMemoryDeliveryZipQueue();
    expect(await queue.enqueue("bk-1")).toEqual({ ok: true });
    expect(queue.messages).toEqual([deliveryZipMessage("bk-1")]);
    queue.failWith = "unavailable";
    expect(await queue.enqueue("bk-2")).toEqual({
      ok: false,
      reason: "unavailable",
    });
    expect(queue.messages).toHaveLength(1);
  });
});

describe("F-20 AC-035 the Azure zip queue", () => {
  it("F-20 AC-035 sends base64 of the id only and hides a failure's detail", async () => {
    const sent: string[] = [];
    let created = 0;
    const queue = createAzureDeliveryZipQueue(
      {
        createIfNotExists: async () => void created++,
        sendMessage: async (text) => void sent.push(text),
      },
      { createIfMissing: true },
    );
    expect(await queue.enqueue("bk-1")).toEqual({ ok: true });
    expect(created).toBe(1);
    expect(Buffer.from(sent[0] ?? "", "base64").toString("utf8")).toBe(
      deliveryZipMessage("bk-1"),
    );
    const broken = createAzureDeliveryZipQueue(
      {
        createIfNotExists: async () => undefined,
        sendMessage: async () => {
          throw new Error("sig=SENTINEL-SAS bob@example.com");
        },
      },
      { createIfMissing: false },
    );
    const result = await broken.enqueue("bk-1");
    expect(result).toEqual({ ok: false, reason: "unavailable" });
    expect(JSON.stringify(result)).not.toContain("SENTINEL");
  });
});

describe("F-20 AC-046 the zip queue from the environment", () => {
  it.each([
    {},
    { DELIVERY_QUEUE_CONNECTION: "  " },
    { DELIVERY_QUEUE_ENDPOINT: "not a url" },
  ])("F-20 AC-046 answers not_configured for %j", async (env) => {
    const queue = createDeliveryZipQueue(env);
    expect(queue.configured).toBe(false);
    expect(await queue.enqueue("bk-1")).toEqual({
      ok: false,
      reason: "not_configured",
    });
  });

  it("F-20 AC-046 is configured with the local connection or the endpoint", () => {
    expect(
      createDeliveryZipQueue({
        DELIVERY_QUEUE_CONNECTION: "UseDevelopmentStorage=true",
      }).configured,
    ).toBe(true);
    expect(
      createDeliveryZipQueue({
        DELIVERY_QUEUE_ENDPOINT: "https://acct.queue.core.windows.net",
      }).configured,
    ).toBe(true);
  });
});
