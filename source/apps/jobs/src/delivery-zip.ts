import { app } from "@azure/functions";
import {
  DELIVERY_ZIP_QUEUE_NAME,
  buildDeliveryZip,
  createDeliveryStore,
  parseDeliveryZipMessage,
  repositoriesFromEnv,
} from "@wcs/server";
import type { BuildZipLog } from "@wcs/server";
import { dequeueCountOf } from "./photo-preview.js";

// The queue trigger of the delivery zip (F-20 AC-018, AC-035, AC-045). The
// message holds a booking id; `buildDeliveryZip` does the work. A failure
// rethrows so the host redelivers the message.
//
// Tries: 3, the host's `maxDequeueCount` in host.json (one value for every
// queue of the app). Delivery number 3 is the last try: the order becomes
// `failed` there, and the host then moves the message to
// `delivery-zip-poison`. A message that is not a booking id is dropped: a retry
// would never fix it. Logs hold the booking id, a state and a code only.
//
// The binding's `connection` is the setting prefix `DELIVERY_QUEUE`: locally
// the setting `DELIVERY_QUEUE` holds the Azurite connection string; in Azure
// `DELIVERY_QUEUE__queueServiceUri` holds the queue endpoint (managed
// identity). The blob store reads `PHOTOS_BLOB_CONNECTION` or
// `PHOTOS_BLOB_ENDPOINT`, as the photo-preview job does.

/** The delivery on which a failure is final; equals `maxDequeueCount` in host.json. */
export const DELIVERY_ZIP_MAX_TRIES = 3;

export type DeliveryZipOutcome = "done" | "dropped";

export interface DeliveryZipHandlerDeps {
  readonly build: (
    bookingId: string,
    options: { readonly lastTry: boolean },
  ) => Promise<unknown>;
  readonly log: (line: string) => void;
}

/** The host hands a JSON message over as an object and other text as a string. */
function messageText(message: unknown): string {
  return typeof message === "string" ? message : JSON.stringify(message);
}

export async function handleDeliveryZipMessage(
  message: unknown,
  dequeueCount: number,
  deps: DeliveryZipHandlerDeps,
): Promise<DeliveryZipOutcome> {
  const parsed = parseDeliveryZipMessage(messageText(message));
  if (parsed === null) {
    deps.log("delivery-zip: message dropped, not a booking id");
    return "dropped";
  }
  await deps.build(parsed.bookingId, {
    lastTry: dequeueCount >= DELIVERY_ZIP_MAX_TRIES,
  });
  return "done";
}

/** The dependencies of the job, built from the environment of the app. */
export function makeDeliveryZipDepsFromEnv(
  env: Readonly<Record<string, string | undefined>>,
  log: (entry: BuildZipLog) => void,
) {
  const { repositories } = repositoriesFromEnv(env);
  return {
    repositories,
    store: createDeliveryStore(env),
    now: () => new Date(),
    log,
  };
}

export function registerDeliveryZip(): void {
  app.storageQueue("delivery-zip", {
    queueName: DELIVERY_ZIP_QUEUE_NAME,
    connection: "DELIVERY_QUEUE",
    handler: async (message, context) => {
      const log = (line: string) => {
        console.info(line);
      };
      await handleDeliveryZipMessage(
        message,
        dequeueCountOf(context.triggerMetadata),
        {
          build: async (bookingId, options) =>
            buildDeliveryZip(
              bookingId,
              makeDeliveryZipDepsFromEnv(process.env, (entry) => {
                log(
                  `delivery-zip: booking ${entry.bookingId} ${entry.state} ${entry.code}`,
                );
              }),
              options,
            ),
          log,
        },
      );
    },
  });
}
