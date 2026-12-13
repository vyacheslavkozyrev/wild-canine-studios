import { DefaultAzureCredential } from "@azure/identity";
import { QueueClient } from "@azure/storage-queue";
import type {
  EnqueueReason,
  EnqueueResult,
  QueueSendPort,
} from "../release/queue.js";

// The preview queue (F-17 AC-015, AC-047). A confirmed upload puts one message
// on the queue; the message names the booking and photo ids and nothing else.
// `enqueue` never throws and its result carries no detail from the service.

export const PHOTO_PREVIEW_QUEUE_NAME = "photo-previews";

export interface PreviewQueue {
  /** False when no queue is set up: previews are not made (F-17 AC-047). */
  readonly configured: boolean;
  enqueue(bookingId: string, photoId: string): Promise<EnqueueResult>;
}

/** The text of the message: the two ids only. */
export function previewMessage(bookingId: string, photoId: string): string {
  return JSON.stringify({ bookingId, photoId });
}

/** The ids of a message, or `null` when it is not one. */
export function parsePreviewMessage(
  text: string,
): { bookingId: string; photoId: string } | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  const { bookingId, photoId } = value as {
    bookingId?: unknown;
    photoId?: unknown;
  };
  if (
    Object.keys(value).length !== 2 ||
    typeof bookingId !== "string" ||
    bookingId === "" ||
    typeof photoId !== "string" ||
    photoId === ""
  ) {
    return null;
  }
  return { bookingId, photoId };
}

/** An in-memory queue for tests; `failWith` makes the next sends fail. */
export interface InMemoryPreviewQueue extends PreviewQueue {
  readonly messages: string[];
  failWith: EnqueueReason | null;
}

export function createInMemoryPreviewQueue(): InMemoryPreviewQueue {
  const queue: InMemoryPreviewQueue = {
    configured: true,
    messages: [],
    failWith: null,
    async enqueue(bookingId, photoId) {
      if (queue.failWith !== null) return { ok: false, reason: queue.failWith };
      queue.messages.push(previewMessage(bookingId, photoId));
      return { ok: true };
    },
  };
  return queue;
}

export function createAzurePreviewQueue(
  port: QueueSendPort,
  options: { readonly createIfMissing: boolean },
): PreviewQueue {
  return {
    configured: true,
    async enqueue(bookingId, photoId) {
      try {
        if (options.createIfMissing) await port.createIfNotExists();
        // The Functions host decodes base64 by default.
        await port.sendMessage(
          Buffer.from(previewMessage(bookingId, photoId), "utf8").toString(
            "base64",
          ),
        );
        return { ok: true };
      } catch {
        return { ok: false, reason: "unavailable" };
      }
    },
  };
}

const notConfigured: PreviewQueue = {
  configured: false,
  async enqueue() {
    return { ok: false, reason: "not_configured" };
  },
};

/**
 * Builds the queue from the environment. `PHOTOS_QUEUE_CONNECTION` (Azurite or
 * a connection string, local) wins; otherwise `PHOTOS_QUEUE_ENDPOINT` with the
 * managed identity `AZURE_CLIENT_ID`; with neither the queue answers
 * `not_configured`. `PHOTOS_QUEUE_NAME` defaults to `photo-previews`.
 */
export function createPreviewQueue(
  env: Readonly<Record<string, string | undefined>>,
): PreviewQueue {
  const value = (name: string): string | undefined => {
    const text = env[name]?.trim();
    return text === undefined || text === "" ? undefined : text;
  };
  const name = value("PHOTOS_QUEUE_NAME") ?? PHOTO_PREVIEW_QUEUE_NAME;
  const connection = value("PHOTOS_QUEUE_CONNECTION");
  try {
    if (connection !== undefined) {
      return createAzurePreviewQueue(new QueueClient(connection, name), {
        createIfMissing: true,
      });
    }
    const endpoint = value("PHOTOS_QUEUE_ENDPOINT");
    if (endpoint === undefined) return notConfigured;
    const url = new URL(endpoint);
    const clientId = value("AZURE_CLIENT_ID");
    const credential = new DefaultAzureCredential(
      clientId === undefined ? {} : { managedIdentityClientId: clientId },
    );
    return createAzurePreviewQueue(
      new QueueClient(`${url.origin}/${name}`, credential),
      { createIfMissing: false },
    );
  } catch {
    // A malformed setting is a setting problem; the SDK's message is dropped.
    return notConfigured;
  }
}
