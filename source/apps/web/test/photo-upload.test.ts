import { describe, expect, it, vi } from "vitest";
import { blockId, createUploader, type UploadItem } from "../lib/photo-upload";

// The browser upload engine (F-17 AC-009 to AC-012), with a fake `fetch`.

const SAS = "https://blob.test/o/p1?sig=x";

interface Call {
  url: string;
  method: string;
  body?: unknown;
  headers?: Record<string, string>;
}

function setup(
  options: {
    failPuts?: number;
    accept?: (name: string) => boolean;
    startFails?: boolean;
    failBlocklist?: boolean;
    hangPuts?: boolean;
  } = {},
) {
  const calls: Call[] = [];
  const signals: (AbortSignal | null | undefined)[] = [];
  let failPuts = options.failPuts ?? 0;
  let active = 0;
  let peak = 0;
  let counter = 0;
  const fetcher = (async (input: string, init?: RequestInit) => {
    const url = String(input);
    calls.push({
      url,
      method: init?.method ?? "GET",
      body: init?.body,
      headers: init?.headers as Record<string, string> | undefined,
    });
    const json = (body: unknown, ok = true) =>
      ({ ok, json: async () => body }) as Response;
    if (options.hangPuts && init?.method === "PUT") {
      signals.push(init.signal);
      return new Promise<Response>((_resolve, reject) => {
        init.signal?.addEventListener("abort", () =>
          reject(new Error("abort")),
        );
      });
    }
    if (url.startsWith("/api/") && url.endsWith("/photos")) {
      if (options.startFails) return json({}, false);
      const { files } = JSON.parse(String(init?.body)) as {
        files: { name: string }[];
      };
      return json(
        files.map((file) =>
          (options.accept?.(file.name) ?? true)
            ? {
                accepted: true,
                photoId: `p${++counter}`,
                uploadUrl: `https://blob.test/o/p${counter}?sig=x`,
              }
            : { accepted: false, reason: "unsupported_type" },
        ),
      );
    }
    if (url.endsWith("/restart")) {
      return json({ uploadUrl: "https://blob.test/o/new?sig=y" });
    }
    if (url.endsWith("/complete")) return json({});
    active += 1;
    peak = Math.max(peak, active);
    await Promise.resolve();
    active -= 1;
    if (options.failBlocklist && url.includes("comp=blocklist")) {
      return json({}, false);
    }
    if (failPuts > 0) {
      failPuts -= 1;
      return json({}, false);
    }
    return json({});
  }) as unknown as typeof fetch;
  let latest: readonly UploadItem[] = [];
  const sleeps: number[] = [];
  const uploader = createUploader({
    bookingId: "b1",
    fetch: fetcher,
    sleep: async (ms) => void sleeps.push(ms),
    blockBytes: 4,
    onChange: (items) => {
      latest = items;
    },
  });
  const settle = async () => {
    for (let i = 0; i < 200; i += 1) await new Promise((r) => setTimeout(r, 0));
  };
  return {
    uploader,
    calls,
    signals,
    sleeps,
    settle,
    items: () => latest,
    peak: () => peak,
  };
}

const file = (name: string, bytes: number, type = "image/jpeg") =>
  new File([new Uint8Array(bytes)], name, { type });

describe("photo upload engine", () => {
  it("F-17 AC-010 sends a file in equal-length blocks, then the block list and complete", async () => {
    const t = setup();
    t.uploader.add([file("a.jpg", 10)]);
    await t.settle();
    const puts = t.calls.filter((c) => c.method === "PUT");
    expect(puts).toHaveLength(4);
    expect(puts[0]?.url).toContain("comp=block&blockid=");
    expect(puts[3]?.url).toContain("comp=blocklist");
    expect(String(puts[3]?.body)).toContain(`<Latest>${blockId(2)}</Latest>`);
    expect(blockId(0)).toHaveLength(blockId(99999).length);
    expect(t.calls.at(-1)?.url).toBe(
      "/api/admin/bookings/b1/photos/p1/complete",
    );
    expect(t.items()[0]).toMatchObject({ status: "done", sentBytes: 10 });
  });

  it("F-17 AC-010 sets the content type on the block list only and calls complete after it succeeded", async () => {
    const t = setup();
    t.uploader.add([file("a.png", 6, "image/png")]);
    await t.settle();
    const puts = t.calls.filter((c) => c.method === "PUT");
    expect(puts[0]?.headers).toBeUndefined();
    expect(puts.at(-1)?.headers?.["x-ms-blob-content-type"]).toBe("image/png");
    const list = t.calls.findIndex((c) => c.url.includes("comp=blocklist"));
    const done = t.calls.findIndex((c) => c.url.endsWith("/complete"));
    expect(list).toBeGreaterThan(-1);
    expect(done).toBeGreaterThan(list);
  });

  it("F-17 AC-010 never calls complete when Put Block List keeps failing", async () => {
    const t = setup({ failBlocklist: true });
    t.uploader.add([file("a.jpg", 6)]);
    await t.settle();
    expect(t.items()[0]?.status).toBe("failed");
    expect(t.calls.some((c) => c.url.endsWith("/complete"))).toBe(false);
  });

  it("F-17 AC-010 puts no file name in a request URL and logs nothing", async () => {
    const t = setup();
    const spies = (["log", "warn", "error", "info"] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => undefined),
    );
    t.uploader.add([file("secret-name.jpg", 6)]);
    await t.settle();
    const urls = t.calls.filter(
      (c) => c.method !== "POST" || c.url.includes("complete"),
    );
    expect(urls.some((c) => c.url.includes("secret-name"))).toBe(false);
    expect(spies.every((s) => s.mock.calls.length === 0)).toBe(true);
    vi.restoreAllMocks();
  });

  it("F-17 AC-009 skips a file that is not JPEG, PNG or WebP and still uploads the rest", async () => {
    const t = setup();
    const skipped = t.uploader.add([
      file("a.heic", 3, "image/heic"),
      file("b.png", 3, "image/png"),
    ]);
    await t.settle();
    expect(skipped).toEqual([{ name: "a.heic", reason: "unsupported_type" }]);
    expect(t.items()).toHaveLength(1);
    expect(t.items()[0]?.status).toBe("done");
  });

  it("F-17 AC-009 skips an empty file with its reason and sends nothing for it", async () => {
    const t = setup();
    const skipped = t.uploader.add([file("empty.jpg", 0, "image/jpeg")]);
    await t.settle();
    expect(skipped).toEqual([{ name: "empty.jpg", reason: "empty_file" }]);
    expect(t.items()).toHaveLength(0);
    expect(t.calls).toHaveLength(0);
  });

  it("F-17 AC-009 marks a file the server refuses as failed, without a request to the store", async () => {
    const t = setup({ accept: () => false });
    t.uploader.add([file("a.jpg", 3)]);
    await t.settle();
    expect(t.items()[0]?.status).toBe("failed");
    expect(t.calls.some((c) => c.method === "PUT")).toBe(false);
  });

  it("F-17 AC-011 uploads three files at a time and queues the rest", async () => {
    const t = setup();
    t.uploader.add(Array.from({ length: 7 }, (_, i) => file(`f${i}.jpg`, 8)));
    await t.settle();
    expect(t.peak()).toBeLessThanOrEqual(3);
    expect(t.items().every((i) => i.status === "done")).toBe(true);
  });

  it("F-17 AC-011 reports progress per file", async () => {
    const t = setup();
    const seen: number[] = [];
    const uploader = createUploader({
      bookingId: "b1",
      fetch: (async (url: string, init?: RequestInit) => ({
        ok: true,
        json: async () =>
          url.endsWith("/photos")
            ? [{ accepted: true, photoId: "p1", uploadUrl: SAS }]
            : {},
        init,
      })) as unknown as typeof fetch,
      blockBytes: 4,
      onChange: (items) => void seen.push(items[0]?.sentBytes ?? 0),
    });
    uploader.add([file("a.jpg", 10)]);
    await t.settle();
    expect(seen).toContain(4);
    expect(seen).toContain(8);
    expect(seen.at(-1)).toBe(10);
  });

  it("F-17 AC-012 retries after a pause with a new link, then succeeds", async () => {
    const t = setup({ failPuts: 2 });
    t.uploader.add([file("a.jpg", 3)]);
    await t.settle();
    expect(t.sleeps).toHaveLength(2);
    expect(t.calls.filter((c) => c.url.endsWith("/restart"))).toHaveLength(2);
    expect(
      t.calls.some((c) => c.url.startsWith("https://blob.test/o/new")),
    ).toBe(true);
    expect(t.items()[0]?.status).toBe("done");
  });

  it("F-17 AC-012 fails after 3 retries and Retry continues with a new link", async () => {
    const t = setup({ failPuts: 4 });
    t.uploader.add([file("a.jpg", 3)]);
    await t.settle();
    expect(t.items()[0]?.status).toBe("failed");
    expect(t.sleeps).toHaveLength(3);
    t.uploader.retry(t.items()[0]?.id ?? 0);
    await t.settle();
    expect(t.items()[0]?.status).toBe("done");
    expect(t.calls.filter((c) => c.url.endsWith("/photos")).length).toBe(1);
  });

  it("F-17 AC-012 Retry of a file the server never started asks the server again", async () => {
    const t = setup({ startFails: true });
    t.uploader.add([file("a.jpg", 3)]);
    await t.settle();
    expect(t.items()[0]?.status).toBe("failed");
    t.uploader.retry(t.items()[0]?.id ?? 0);
    await t.settle();
    expect(t.calls.filter((c) => c.url.endsWith("/photos"))).toHaveLength(2);
  });

  it("F-17 AC-011 removes a failed file from the queue", async () => {
    const t = setup({ startFails: true });
    t.uploader.add([file("a.jpg", 3)]);
    await t.settle();
    t.uploader.remove(t.items()[0]?.id ?? 0);
    expect(t.items()).toHaveLength(0);
  });

  it("F-17 AC-037 Remove on a file being sent stops its requests and removes the started record", async () => {
    const t = setup({ hangPuts: true });
    t.uploader.add([file("a.jpg", 10)]);
    await t.settle();
    expect(t.items()[0]?.status).toBe("uploading");
    t.uploader.remove(t.items()[0]?.id ?? 0);
    await t.settle();
    expect(t.items()).toHaveLength(0);
    expect(t.signals[0]?.aborted).toBe(true);
    expect(
      t.calls.filter((c) => c.method === "DELETE").map((c) => c.url),
    ).toEqual(["/api/admin/bookings/b1/photos/p1"]);
    expect(t.calls.some((c) => c.url.endsWith("/complete"))).toBe(false);
    expect(t.calls.some((c) => c.url.endsWith("/restart"))).toBe(false);
    expect(t.sleeps).toHaveLength(0);
  });

  it("F-17 AC-037 Remove on a waiting file removes its started record and it never starts", async () => {
    const t = setup({ hangPuts: true });
    t.uploader.add([1, 2, 3, 4].map((n) => file(`f${n}.jpg`, 10)));
    await t.settle();
    const waiting = t.items().find((item) => item.status === "waiting");
    expect(waiting).toBeDefined();
    t.uploader.remove(waiting?.id ?? 0);
    await t.settle();
    expect(t.items()).toHaveLength(3);
    expect(t.calls.filter((c) => c.method === "DELETE")).toHaveLength(1);
  });
});
