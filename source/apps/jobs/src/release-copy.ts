import { app } from "@azure/functions";
import {
  RELEASE_COPY_QUEUE_NAME,
  createContentReader,
  createAgreementStore,
  createEmailService,
  createEmailTemplateReader,
  deliverReleaseCopy,
  parseReleaseCopyMessage,
  repositoriesFromEnv,
} from "@wcs/server";
import type { DeliverCopyDeps } from "@wcs/server";

// The queue trigger of the signed copy (F-15 AC-024, AC-026, AC-027, AC-041).
// The message names a release id; `deliverReleaseCopy` does the work. A failed
// delivery rethrows so the host retries the message and, after
// `maxDequeueCount` (host.json), moves it to `release-copies-poison`. A message
// that is not a release id is dropped: a retry would never fix it. Nothing of
// the message or of a failure is logged beyond the step name.
//
// The binding's `connection` is the setting prefix `RELEASE_QUEUE`: locally the
// setting `RELEASE_QUEUE` holds the Azurite connection string
// (`local.settings.example.json`); in Azure `RELEASE_QUEUE__queueServiceUri`
// holds the queue endpoint and the managed identity is used. This is not the
// web app's `RELEASE_QUEUE_CONNECTION` / `RELEASE_QUEUE_ENDPOINT` (it sends; the
// host reads). The queue name is fixed; the poison queue is the host's default
// `release-copies-poison`.

export type ReleaseCopyOutcome = "delivered" | "dropped";

export interface ReleaseCopyHandlerDeps {
  readonly deliver: (releaseId: string) => Promise<unknown>;
  readonly log: (line: string) => void;
}

/** The host hands a JSON message over as an object and other text as a string. */
function messageText(message: unknown): string {
  return typeof message === "string" ? message : JSON.stringify(message);
}

export async function handleReleaseCopyMessage(
  message: unknown,
  deps: ReleaseCopyHandlerDeps,
): Promise<ReleaseCopyOutcome> {
  const releaseId = parseReleaseCopyMessage(messageText(message));
  if (releaseId === null) {
    deps.log("release-copy: message dropped, not a release id");
    return "dropped";
  }
  try {
    await deps.deliver(releaseId);
  } catch (error) {
    const step =
      error instanceof Error && "step" in error
        ? String((error as { step: unknown }).step)
        : "unknown";
    deps.log(`release-copy: delivery failed at ${step}`);
    throw error;
  }
  return "delivered";
}

/** The dependencies of a delivery, built from the environment of the app. */
export function deliverDepsFromEnv(
  env: Readonly<Record<string, string | undefined>>,
): DeliverCopyDeps {
  const { repositories } = repositoriesFromEnv(env);
  return {
    repositories,
    store: createAgreementStore(env),
    email: createEmailService({
      templates: createEmailTemplateReader(repositories),
      content: createContentReader(repositories),
    }),
    now: () => new Date(),
  };
}

export function registerReleaseCopy(): void {
  app.storageQueue("release-copy", {
    queueName: RELEASE_COPY_QUEUE_NAME,
    connection: "RELEASE_QUEUE",
    handler: async (message) => {
      await handleReleaseCopyMessage(message, {
        deliver: (releaseId) =>
          deliverReleaseCopy(releaseId, deliverDepsFromEnv(process.env)),
        log: (line) => {
          console.info(line);
        },
      });
    },
  });
}
