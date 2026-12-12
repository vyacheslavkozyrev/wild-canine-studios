import { app } from "@azure/functions";
import {
  createContentReader,
  createEmailService,
  createEmailTemplateReader,
  expireOverdueDeposits,
  repositoriesFromEnv,
} from "@wcs/server";
import type {
  ExpireDepositsContext,
  ExpireDepositsLogEntry,
  ExpireDepositsResult,
} from "@wcs/server";

// The hourly timer of the deposit deadline (F-16 AC-026, AC-029). The job
// declines the bookings whose deposit deadline has passed. `expireOverdueDeposits`
// never throws: a failure shows in the returned counts, which the handler logs
// (counts and booking ids only, never a personal value) and returns so the
// host's log shows them. The job has no Stripe dependency.

/** Once an hour, on the hour (NCRONTAB: second minute hour day month weekday). */
export const EXPIRE_DEPOSITS_SCHEDULE = "0 0 * * * *";

export interface ExpireDepositsHandlerDeps {
  readonly expire: () => Promise<ExpireDepositsResult>;
  readonly log: (line: string) => void;
}

export async function handleExpireDeposits(
  deps: ExpireDepositsHandlerDeps,
): Promise<ExpireDepositsResult> {
  const result = await deps.expire();
  const { expired, skipped, failed, slotNotFreed, slotFreedLater } = result;
  const counts =
    `expired=${expired} skipped=${skipped} failed=${failed} ` +
    `slotNotFreed=${slotNotFreed} slotFreedLater=${slotFreedLater}`;
  if (!result.listed) {
    deps.log(`expire-deposits: the bookings could not be listed, ${counts}`);
  } else if (failed > 0 || slotNotFreed > 0) {
    deps.log(
      `expire-deposits: finished with failures, ${counts} ` +
        `failedIds=${result.failedIds.join(",")} ` +
        `slotNotFreedIds=${result.slotNotFreedIds.join(",")}`,
    );
  } else {
    deps.log(`expire-deposits: finished, ${counts}`);
  }
  return result;
}

/** The dependencies of a run, built from the environment of the app. */
export function expireDepositsContextFromEnv(
  env: Readonly<Record<string, string | undefined>>,
  log: (entry: ExpireDepositsLogEntry) => void,
): ExpireDepositsContext {
  const { repositories } = repositoriesFromEnv(env);
  return {
    repositories,
    email: createEmailService({
      templates: createEmailTemplateReader(repositories),
      content: createContentReader(repositories),
    }),
    now: new Date(),
    log,
  };
}

export function registerExpireDeposits(): void {
  app.timer("expire-deposits", {
    schedule: EXPIRE_DEPOSITS_SCHEDULE,
    runOnStartup: false,
    handler: async () => {
      await handleExpireDeposits({
        expire: () =>
          expireOverdueDeposits(
            expireDepositsContextFromEnv(process.env, (entry) => {
              if (entry.event === "finished") return;
              console.info(
                `expire-deposits: ${entry.event}` +
                  ("bookingId" in entry ? ` ${entry.bookingId}` : ""),
              );
            }),
          ),
        log: (line) => {
          console.info(line);
        },
      });
    },
  });
}
