import { app } from "@azure/functions";
import {
  closeDueGalleries,
  createBookingStorageDeleterFromEnv,
  createContentReader,
  createDeliveryStore,
  createEmailService,
  createEmailTemplateReader,
  deleteExpiredGalleries,
  repositoriesFromEnv,
  sendDueReminders,
} from "@wcs/server";
import type {
  CloseGalleriesResult,
  DeleteExpiredResult,
  SendRemindersResult,
} from "@wcs/server";

// The daily timer of the gallery lifecycle (F-21 AC-006, AC-037, AC-051). One
// run closes the galleries whose window has ended, sends the due reminders,
// then deletes the expired galleries, in that order. Each step is independent:
// a step that throws or lists nothing is logged and never stops the next one.
// The log carries counts and booking ids only, never an address, a name or a
// token.

/** Once a day at 03:00 UTC (NCRONTAB: second minute hour day month weekday). */
export const GALLERY_LIFECYCLE_DEFAULT_SCHEDULE = "0 0 3 * * *";

/** The schedule from the app setting `GALLERY_LIFECYCLE_SCHEDULE`, else the default. */
export function galleryLifecycleSchedule(
  env: Readonly<Record<string, string | undefined>>,
): string {
  const value = env["GALLERY_LIFECYCLE_SCHEDULE"]?.trim();
  return value === undefined || value === ""
    ? GALLERY_LIFECYCLE_DEFAULT_SCHEDULE
    : value;
}

export interface GalleryLifecycleSteps {
  readonly close: () => Promise<CloseGalleriesResult>;
  readonly remind: () => Promise<SendRemindersResult>;
  readonly remove: () => Promise<DeleteExpiredResult>;
  readonly log: (line: string) => void;
}

export interface GalleryLifecycleOutcome {
  readonly close: CloseGalleriesResult | "threw";
  readonly remind: SendRemindersResult | "threw";
  readonly remove: DeleteExpiredResult | "threw";
}

function describe(
  step: string,
  result: {
    readonly listed: boolean;
    readonly failed: number;
    readonly failedIds: readonly string[];
  },
  counts: string,
): string {
  if (!result.listed) {
    return `gallery-lifecycle: ${step} could not list the galleries, ${counts}`;
  }
  if (result.failed > 0) {
    return (
      `gallery-lifecycle: ${step} finished with failures, ${counts} ` +
      `failedIds=${result.failedIds.join(",")}`
    );
  }
  return `gallery-lifecycle: ${step} finished, ${counts}`;
}

async function guarded<T>(
  step: string,
  run: () => Promise<T>,
  log: (line: string) => void,
): Promise<T | "threw"> {
  try {
    return await run();
  } catch {
    // The reason is not logged: an error text may carry a personal value.
    log(`gallery-lifecycle: ${step} threw`);
    return "threw";
  }
}

export async function handleGalleryLifecycle(
  steps: GalleryLifecycleSteps,
): Promise<GalleryLifecycleOutcome> {
  const { log } = steps;
  const close = await guarded("close", steps.close, log);
  if (close !== "threw") {
    log(
      describe(
        "close",
        close,
        `closed=${close.closed} skipped=${close.skipped} failed=${close.failed}`,
      ),
    );
  }
  const remind = await guarded("remind", steps.remind, log);
  if (remind !== "threw") {
    log(
      describe(
        "remind",
        remind,
        `sent=${remind.sent} skipped=${remind.skipped} failed=${remind.failed}`,
      ),
    );
  }
  const remove = await guarded("delete", steps.remove, log);
  if (remove !== "threw") {
    log(
      describe(
        "delete",
        remove,
        `deleted=${remove.deleted} skipped=${remove.skipped} failed=${remove.failed}`,
      ),
    );
  }
  return { close, remind, remove };
}

/** The steps of a run, built from the environment of the app. */
export function galleryLifecycleStepsFromEnv(
  env: Readonly<Record<string, string | undefined>>,
  log: (line: string) => void,
): GalleryLifecycleSteps {
  const { repositories } = repositoriesFromEnv(env);
  const now = new Date();
  const entryLog =
    (step: string) =>
    (entry: { readonly event: string; readonly bookingId?: string }) => {
      if (entry.event === "finished") return;
      log(
        `gallery-lifecycle: ${step} ${entry.event}` +
          (entry.bookingId !== undefined ? ` ${entry.bookingId}` : ""),
      );
    };
  return {
    close: () =>
      closeDueGalleries({ repositories, now, log: entryLog("close") }),
    remind: () =>
      sendDueReminders({
        repositories,
        email: createEmailService({
          templates: createEmailTemplateReader(repositories),
          content: createContentReader(repositories),
        }),
        now,
        siteUrl: env["SITE_URL"],
        linkSecret: env["GALLERY_COOKIE_SECRET"],
        log: entryLog("remind"),
      }),
    remove: () =>
      deleteExpiredGalleries({
        repositories,
        storage: createBookingStorageDeleterFromEnv(
          env,
          createDeliveryStore(env),
        ),
        now,
        log: entryLog("delete"),
      }),
    log,
  };
}

export function registerGalleryLifecycle(): void {
  app.timer("gallery-lifecycle", {
    schedule: galleryLifecycleSchedule(process.env),
    runOnStartup: false,
    handler: async () => {
      await handleGalleryLifecycle(
        galleryLifecycleStepsFromEnv(process.env, (line) => {
          console.info(line);
        }),
      );
    },
  });
}
