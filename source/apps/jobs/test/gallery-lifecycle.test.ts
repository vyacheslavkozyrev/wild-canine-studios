import { describe, expect, it, vi } from "vitest";
import type {
  CloseGalleriesResult,
  DeleteExpiredResult,
  SendRemindersResult,
} from "@wcs/server";
import {
  GALLERY_LIFECYCLE_DEFAULT_SCHEDULE,
  galleryLifecycleSchedule,
  handleGalleryLifecycle,
} from "../src/gallery-lifecycle";

vi.mock("@azure/functions", () => ({
  app: { setup: vi.fn(), storageQueue: vi.fn(), timer: vi.fn() },
}));

const closed: CloseGalleriesResult = {
  closed: 2,
  skipped: 0,
  failed: 0,
  failedIds: [],
  listed: true,
};
const reminded: SendRemindersResult = {
  sent: 3,
  skipped: 1,
  failed: 0,
  failedIds: [],
  listed: true,
};
const deleted: DeleteExpiredResult = {
  deleted: 1,
  skipped: 0,
  failed: 0,
  failedIds: [],
  listed: true,
};

function setup(overrides: {
  close?: () => Promise<CloseGalleriesResult>;
  remind?: () => Promise<SendRemindersResult>;
  remove?: () => Promise<DeleteExpiredResult>;
}) {
  const calls: string[] = [];
  const lines: string[] = [];
  const steps = {
    close:
      overrides.close ??
      (async () => {
        calls.push("close");
        return closed;
      }),
    remind:
      overrides.remind ??
      (async () => {
        calls.push("remind");
        return reminded;
      }),
    remove:
      overrides.remove ??
      (async () => {
        calls.push("delete");
        return deleted;
      }),
    log: (line: string) => lines.push(line),
  };
  return { calls, lines, steps };
}

describe("F-21 gallery-lifecycle timer", () => {
  it("F-21 AC-051 runs once a day in UTC by default", () => {
    expect(GALLERY_LIFECYCLE_DEFAULT_SCHEDULE).toBe("0 0 3 * * *");
    expect(galleryLifecycleSchedule({})).toBe("0 0 3 * * *");
    expect(galleryLifecycleSchedule({ GALLERY_LIFECYCLE_SCHEDULE: " " })).toBe(
      "0 0 3 * * *",
    );
  });

  it("F-21 AC-051 takes the schedule from the app setting", () => {
    expect(
      galleryLifecycleSchedule({ GALLERY_LIFECYCLE_SCHEDULE: "0 30 4 * * *" }),
    ).toBe("0 30 4 * * *");
  });

  it("F-21 AC-006 closes, reminds, then deletes, logging counts only", async () => {
    const order: string[] = [];
    const { lines, steps } = setup({
      close: async () => {
        order.push("close");
        return closed;
      },
      remind: async () => {
        order.push("remind");
        return reminded;
      },
      remove: async () => {
        order.push("delete");
        return deleted;
      },
    });
    const outcome = await handleGalleryLifecycle(steps);
    expect(order).toEqual(["close", "remind", "delete"]);
    expect(outcome).toEqual({
      close: closed,
      remind: reminded,
      remove: deleted,
    });
    expect(lines).toEqual([
      "gallery-lifecycle: close finished, closed=2 skipped=0 failed=0",
      "gallery-lifecycle: remind finished, sent=3 skipped=1 failed=0",
      "gallery-lifecycle: delete finished, deleted=1 skipped=0 failed=0",
    ]);
  });

  it("F-21 AC-037 a step that throws never stops the next, and its error text is not logged", async () => {
    const { calls, lines, steps } = setup({
      close: async () => {
        throw new Error("secret@example.com");
      },
    });
    const outcome = await handleGalleryLifecycle(steps);
    expect(outcome.close).toBe("threw");
    expect(calls).toEqual(["remind", "delete"]);
    expect(lines[0]).toBe("gallery-lifecycle: close threw");
    expect(lines.join("\n")).not.toContain("secret");
  });

  it("F-21 AC-037 a failing reminder step still lets the deletion run", async () => {
    const { calls, steps } = setup({
      remind: async () => {
        throw new Error("down");
      },
    });
    const outcome = await handleGalleryLifecycle(steps);
    expect(outcome.remind).toBe("threw");
    expect(calls).toEqual(["close", "delete"]);
  });

  it("F-21 AC-037 shows failed ids and unlisted runs without throwing", async () => {
    const { lines, steps } = setup({
      close: async () => ({ ...closed, failed: 1, failedIds: ["b-1", "b-2"] }),
      remove: async () => ({ ...deleted, deleted: 0, listed: false }),
    });
    await handleGalleryLifecycle(steps);
    expect(lines[0]).toContain("finished with failures");
    expect(lines[0]).toContain("failedIds=b-1,b-2");
    expect(lines[2]).toContain("could not list the galleries");
  });
});
