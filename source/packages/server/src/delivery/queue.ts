import { DefaultAzureCredential } from "@azure/identity";
import { QueueClient } from "@azure/storage-queue";
import type {
  EnqueueReason,
  EnqueueResult,
  QueueSendPort,
} from "../release/queue.js";

// The zip queue (F-20 AC-012, AC-035, AC-046). A paid order puts one message
// on the queue; the message holds the booking id and nothing else. `enqueue`
// never throws and its result carries no detail from the service.

export const DELIVERY_ZIP_QUEUE_NAME = "delivery-zip";

export interface DeliveryZipQueue {
  /** False when no queue is set up: the zip stays preparing (AC-046). */
  readonly configured: boolean;
  enqueue(bookingId: string): Promise<EnqueueResult>;
}

/** The text of the message: the booking id only. */
export function deliveryZipMessage(bookingId: string): string {
  return JSON.stringify({ bookingId });
}

/** The booking id of a message, or `null` when it is not one. */
export function parseDeliveryZipMessage(
  text: string,
): { bookingId: string } | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  const { bookingId } = value as { bookingId?: unknown };
  if (
    Object.keys(value).length !== 1 ||
    typeof bookingId !== "string" ||
    bookingId === ""
  ) {
    return null;
  }
  return { bookingId };
}

/** An in-memory queue for tests; `failWith` makes the next sends fail. */
export interface InMemoryDeliveryZipQueue extends DeliveryZipQueue {
  readonly messages: string[];
  failWith: EnqueueReason | null;
}

export function createInMemoryDeliveryZipQueue(): InMemoryDeliveryZipQueue {
  const queue: InMemoryDeliveryZipQueue = {
    configured: true,
    messages: [],
    failWith: null,
    async enqueue(bookingId) {
      if (queue.failWith !== null) return { ok: false, reason: queue.failWith };
      queue.messages.push(deliveryZipMessage(bookingId));
      return { ok: true };
    },
  };
  return queue;
}

export function createAzureDeliveryZipQueue(
  port: QueueSendPort,
  options: { readonly createIfMissing: boolean },
): DeliveryZipQueue {
  return {
    configured: true,
    async enqueue(bookingId) {
      try {
        if (options.createIfMissing) await port.createIfNotExists();
        // The Functions host decodes base64 by default.
        await port.sendMessage(
          Buffer.from(deliveryZipMessage(bookingId), "utf8").toString("base64"),
        );
        return { ok: true };
      } catch {
        return { ok: false, reason: "unavailable" };
      }
    },
  };
}

export const notConfiguredDeliveryZipQueue: DeliveryZipQueue = {
  configured: false,
  async enqueue() {
    return { ok: false, reason: "not_configured" };
  },
};

/**
 * Builds the queue from the environment. `DELIVERY_QUEUE_CONNECTION` (Azurite
 * or a connection string, local) wins; otherwise `DELIVERY_QUEUE_ENDPOINT`
 * with the managed identity `AZURE_CLIENT_ID`; with neither the queue answers
 * `not_configured`. `DELIVERY_QUEUE_NAME` defaults to `delivery-zip`.
 */
export function createDeliveryZipQueue(
  env: Readonly<Record<string, string | undefined>>,
): DeliveryZipQueue {
  const value = (name: string): string | undefined => {
    const text = env[name]?.trim();
    return text === undefined || text === "" ? undefined : text;
  };
  const name = value("DELIVERY_QUEUE_NAME") ?? DELIVERY_ZIP_QUEUE_NAME;
  const connection = value("DELIVERY_QUEUE_CONNECTION");
  try {
    if (connection !== undefined) {
      return createAzureDeliveryZipQueue(new QueueClient(connection, name), {
        createIfMissing: true,
      });
    }
    const endpoint = value("DELIVERY_QUEUE_ENDPOINT");
    if (endpoint === undefined) return notConfiguredDeliveryZipQueue;
    const url = new URL(endpoint);
    const clientId = value("AZURE_CLIENT_ID");
    const credential = new DefaultAzureCredential(
      clientId === undefined ? {} : { managedIdentityClientId: clientId },
    );
    return createAzureDeliveryZipQueue(
      new QueueClient(`${url.origin}/${name}`, credential),
      { createIfMissing: false },
    );
  } catch {
    // A malformed setting is a setting problem; the SDK's message is dropped.
    return notConfiguredDeliveryZipQueue;
  }
}
