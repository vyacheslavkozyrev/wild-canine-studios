import { app } from "@azure/functions";
import {
  PHOTO_PREVIEW_QUEUE_NAME,
  createOriginalStore,
  createPreviewStore,
  makePhotoPreview,
  parsePreviewMessage,
  readWatermarkArtwork,
  repositoriesFromEnv,
} from "@wcs/server";
import type { PhotoPreviewLog } from "@wcs/server";

// The queue trigger of the watermarked preview (F-17 AC-023 to AC-026,
// AC-047). The message names a booking and a photo; `makePhotoPreview` does the
// work. A failure rethrows so the host redelivers the message.
//
// Tries: the spec allows 3. The host's `maxDequeueCount` in host.json is one
// value for every queue of the app, so it is 3 (release-copies shares it).
// Delivery number 3 is the last try: the photo becomes `failed` there, and the
// host then moves the message to `photo-previews-poison`. Were the host's limit
// higher, deliveries 4 and 5 would find a `failed` photo, end quietly and the
// message would never reach the poison queue. A message that is not two ids is
// dropped: a retry would never fix it. Logs hold ids, the state and a code only.
//
// The binding's `connection` is the setting prefix `PHOTOS_QUEUE`: locally the
// setting `PHOTOS_QUEUE` holds the Azurite connection string; in Azure
// `PHOTOS_QUEUE__queueServiceUri` holds the queue endpoint (managed identity).
// The blob stores read `PHOTOS_BLOB_CONNECTION` or `PHOTOS_BLOB_ENDPOINT`.

/** The delivery on which a failure is final; equals `maxDequeueCount` in host.json. */
export const PHOTO_PREVIEW_MAX_TRIES = 3;

export type PhotoPreviewOutcome = "done" | "dropped";

export interface PhotoPreviewHandlerDeps {
  readonly make: (
    bookingId: string,
    photoId: string,
    options: { readonly lastTry: boolean },
  ) => Promise<unknown>;
  readonly log: (line: string) => void;
}

/** The host hands a JSON message over as an object and other text as a string. */
function messageText(message: unknown): string {
  return typeof message === "string" ? message : JSON.stringify(message);
}

/** The delivery number from the trigger metadata; 1 when it is missing. */
export function dequeueCountOf(metadata: unknown): number {
  const raw =
    typeof metadata === "object" && metadata !== null
      ? (metadata as Record<string, unknown>)["dequeueCount"]
      : undefined;
  const count = typeof raw === "string" ? Number(raw) : raw;
  return typeof count === "number" && Number.isInteger(count) && count >= 1
    ? count
    : 1;
}

export async function handlePhotoPreviewMessage(
  message: unknown,
  dequeueCount: number,
  deps: PhotoPreviewHandlerDeps,
): Promise<PhotoPreviewOutcome> {
  const ids = parsePreviewMessage(messageText(message));
  if (ids === null) {
    deps.log("photo-preview: message dropped, not a booking and photo id");
    return "dropped";
  }
  await deps.make(ids.bookingId, ids.photoId, {
    lastTry: dequeueCount >= PHOTO_PREVIEW_MAX_TRIES,
  });
  return "done";
}

/** The dependencies of the job, built from the environment of the app. */
export async function makePreviewDepsFromEnv(
  env: Readonly<Record<string, string | undefined>>,
  log: (entry: PhotoPreviewLog) => void,
) {
  const { repositories } = repositoriesFromEnv(env);
  const artwork = await readWatermarkArtwork();
  return {
    photos: repositories.photos,
    originals: createOriginalStore(env),
    previews: createPreviewStore(env),
    artwork: artwork.ok ? artwork.value : null,
    now: () => new Date(),
    log,
  };
}

export function registerPhotoPreview(): void {
  app.storageQueue("photo-preview", {
    queueName: PHOTO_PREVIEW_QUEUE_NAME,
    connection: "PHOTOS_QUEUE",
    handler: async (message, context) => {
      const log = (line: string) => {
        console.info(line);
      };
      await handlePhotoPreviewMessage(
        message,
        dequeueCountOf(context.triggerMetadata),
        {
          make: async (bookingId, photoId, options) =>
            makePhotoPreview(
              bookingId,
              photoId,
              await makePreviewDepsFromEnv(process.env, (entry) => {
                log(
                  `photo-preview: booking ${entry.bookingId} photo ${entry.photoId} ${entry.state} ${entry.code}`,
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
