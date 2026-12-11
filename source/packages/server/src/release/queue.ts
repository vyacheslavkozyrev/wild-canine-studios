import { DefaultAzureCredential } from "@azure/identity";
import { QueueClient } from "@azure/storage-queue";

// The copy queue (F-15 AC-024, AC-041). A signed release puts one message on
// the queue; the message names the release id and nothing else. The job reads
// the release, renders the PDF and sends it. `enqueue` never throws and its
// result carries no detail from the service: the SDK's messages can echo
// addresses and keys.

export const RELEASE_COPY_QUEUE_NAME = "release-copies";

export type EnqueueReason = "not_configured" | "unavailable";

export type EnqueueResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: EnqueueReason };

export interface ReleaseCopyQueue {
  enqueue(releaseId: string): Promise<EnqueueResult>;
}

/** The text of the message: the release id only. */
export function releaseCopyMessage(releaseId: string): string {
  return JSON.stringify({ releaseId });
}

/** The release id of a message, or `null` when it is not one. */
export function parseReleaseCopyMessage(text: string): string | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  const keys = Object.keys(value);
  const id = (value as { releaseId?: unknown }).releaseId;
  if (keys.length !== 1 || typeof id !== "string" || id === "") return null;
  return id;
}

/** An in-memory queue for tests; `failWith` makes the next sends fail. */
export interface InMemoryReleaseCopyQueue extends ReleaseCopyQueue {
  readonly messages: string[];
  failWith: EnqueueReason | null;
}

export function createInMemoryReleaseCopyQueue(): InMemoryReleaseCopyQueue {
  const queue: InMemoryReleaseCopyQueue = {
    messages: [],
    failWith: null,
    async enqueue(releaseId) {
      if (queue.failWith !== null) return { ok: false, reason: queue.failWith };
      queue.messages.push(releaseCopyMessage(releaseId));
      return { ok: true };
    },
  };
  return queue;
}

/** What the adapter needs from a queue client; the tests fake it. */
export interface QueueSendPort {
  createIfNotExists(): Promise<unknown>;
  sendMessage(text: string): Promise<unknown>;
}

export function createAzureReleaseCopyQueue(
  port: QueueSendPort,
  options: { readonly createIfMissing: boolean },
): ReleaseCopyQueue {
  return {
    async enqueue(releaseId) {
      try {
        if (options.createIfMissing) {
          await port.createIfNotExists();
        }
        // The Functions host decodes base64 by default.
        await port.sendMessage(
          Buffer.from(releaseCopyMessage(releaseId), "utf8").toString("base64"),
        );
        return { ok: true };
      } catch {
        return { ok: false, reason: "unavailable" };
      }
    },
  };
}

const notConfigured: ReleaseCopyQueue = {
  async enqueue() {
    return { ok: false, reason: "not_configured" };
  },
};

/**
 * Builds the queue from the environment. `RELEASE_QUEUE_CONNECTION` (Azurite or
 * a connection string, local) wins; otherwise `RELEASE_QUEUE_ENDPOINT` with
 * the managed identity `AZURE_CLIENT_ID`; with neither the queue answers
 * `not_configured`. `RELEASE_QUEUE_NAME` defaults to `release-copies`.
 */
export function createReleaseCopyQueue(
  env: Readonly<Record<string, string | undefined>>,
): ReleaseCopyQueue {
  const value = (name: string): string | undefined => {
    const text = env[name]?.trim();
    return text === undefined || text === "" ? undefined : text;
  };
  const name = value("RELEASE_QUEUE_NAME") ?? RELEASE_COPY_QUEUE_NAME;
  const connection = value("RELEASE_QUEUE_CONNECTION");
  try {
    if (connection !== undefined) {
      return createAzureReleaseCopyQueue(new QueueClient(connection, name), {
        createIfMissing: true,
      });
    }
    const endpoint = value("RELEASE_QUEUE_ENDPOINT");
    if (endpoint === undefined) return notConfigured;
    const url = new URL(endpoint);
    const clientId = value("AZURE_CLIENT_ID");
    const credential = new DefaultAzureCredential(
      clientId === undefined ? {} : { managedIdentityClientId: clientId },
    );
    return createAzureReleaseCopyQueue(
      new QueueClient(`${url.origin}/${name}`, credential),
      { createIfMissing: false },
    );
  } catch {
    // A malformed setting is a setting problem; the SDK's message is dropped.
    return notConfigured;
  }
}
