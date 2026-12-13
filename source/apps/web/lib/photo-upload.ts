import { isAcceptedPhotoFile } from "@wcs/core";

// The browser upload engine of a session's photos (F-17 AC-009 to AC-012):
// logic only, no UI. A file goes straight to Blob Storage in blocks with the
// write-only link the server gave; no file is read whole into memory.

export const BLOCK_BYTES = 4 * 1024 * 1024;
export const CONCURRENCY = 3;
export const RETRIES = 3;
export const RETRY_PAUSE_MS = 2000;

export type UploadStatus = "waiting" | "uploading" | "done" | "failed";

/** One file of the queue, as the rows show it. */
export interface UploadItem {
  readonly id: number;
  readonly file: File;
  readonly status: UploadStatus;
  readonly sentBytes: number;
}

/** A file left out of a drop, with the reason. */
export interface SkippedFile {
  readonly name: string;
  readonly reason: "unsupported_type" | "empty_file";
}

export interface UploaderOptions {
  readonly bookingId: string;
  readonly onChange: (items: readonly UploadItem[]) => void;
  readonly fetch?: typeof fetch;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly concurrency?: number;
  readonly retries?: number;
  readonly pauseMs?: number;
  readonly blockBytes?: number;
}

export interface Uploader {
  /** Queues the accepted files; returns the skipped ones. */
  add(files: readonly File[]): SkippedFile[];
  /** Tries a failed file again with a new link. */
  retry(id: number): void;
  /** Drops a file from the queue; a file being sent is stopped, and the
   * record the server started for it is removed. */
  remove(id: number): void;
  items(): readonly UploadItem[];
}

interface Entry extends UploadItem {
  photoId?: string;
  uploadUrl?: string;
  removed?: boolean;
  controller?: AbortController;
}

/** The base64 id of block `index`; all ids have the same length. */
export function blockId(index: number): string {
  return btoa(String(index).padStart(8, "0"));
}

export function createUploader(options: UploaderOptions): Uploader {
  const doFetch = options.fetch ?? ((...args) => fetch(...args));
  const sleep =
    options.sleep ?? ((ms) => new Promise((done) => setTimeout(done, ms)));
  const limit = options.concurrency ?? CONCURRENCY;
  const retries = options.retries ?? RETRIES;
  const pauseMs = options.pauseMs ?? RETRY_PAUSE_MS;
  const blockBytes = options.blockBytes ?? BLOCK_BYTES;
  const base = `/api/admin/bookings/${encodeURIComponent(options.bookingId)}/photos`;
  let entries: Entry[] = [];
  let nextId = 1;
  let running = 0;

  const publish = () => {
    options.onChange(
      entries.map(({ id, file, status, sentBytes }) => ({
        id,
        file,
        status,
        sentBytes,
      })),
    );
  };
  const update = (entry: Entry, change: Partial<Entry>) => {
    Object.assign(entry, change);
    publish();
  };

  async function post(
    path: string,
    body?: unknown,
    signal?: AbortSignal,
  ): Promise<unknown> {
    const response = await doFetch(path, {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) throw new Error("request_failed");
    return response.json();
  }

  async function start(batch: Entry[]): Promise<void> {
    try {
      const answer = (await post(base, {
        files: batch.map(({ file }) => ({
          name: file.name,
          size: file.size,
          type: file.type,
        })),
      })) as readonly {
        accepted: boolean;
        photoId?: string;
        uploadUrl?: string;
      }[];
      batch.forEach((entry, index) => {
        const started = answer[index];
        if (entry.removed) {
          // Removed while the server was starting it: undo the record.
          if (started?.accepted && started.photoId) {
            void discard(started.photoId);
          }
        } else if (started?.accepted && started.photoId && started.uploadUrl) {
          Object.assign(entry, {
            photoId: started.photoId,
            uploadUrl: started.uploadUrl,
          });
        } else {
          Object.assign(entry, { status: "failed" });
        }
      });
    } catch {
      for (const entry of batch) Object.assign(entry, { status: "failed" });
    }
    publish();
  }

  async function discard(photoId: string): Promise<void> {
    try {
      await doFetch(`${base}/${photoId}`, { method: "DELETE" });
    } catch {
      // Best effort: a record left behind is removed from the photo list.
    }
  }

  async function put(
    url: string,
    query: string,
    body: Blob | string,
    signal: AbortSignal | undefined,
    headers?: Record<string, string>,
  ) {
    const response = await doFetch(`${url}&${query}`, {
      method: "PUT",
      headers,
      body,
      signal,
    });
    if (!response.ok) throw new Error("put_failed");
  }

  async function send(entry: Entry, url: string): Promise<void> {
    const signal = entry.controller?.signal;
    const ids: string[] = [];
    for (let at = 0; at < entry.file.size; at += blockBytes) {
      if (entry.removed) return;
      const end = Math.min(at + blockBytes, entry.file.size);
      const id = blockId(ids.length);
      await put(
        url,
        `comp=block&blockid=${encodeURIComponent(id)}`,
        entry.file.slice(at, end),
        signal,
      );
      ids.push(id);
      update(entry, { sentBytes: end });
    }
    const list = ids.map((id) => `<Latest>${id}</Latest>`).join("");
    await put(
      url,
      "comp=blocklist",
      `<?xml version="1.0" encoding="utf-8"?><BlockList>${list}</BlockList>`,
      signal,
      // Put Block List sets the blob's content type (Put Block needs no header).
      {
        "Content-Type": "application/xml",
        "x-ms-blob-content-type": entry.file.type,
      },
    );
    if (entry.removed) return;
    await post(`${base}/${entry.photoId}/complete`, undefined, signal);
  }

  async function run(entry: Entry): Promise<void> {
    entry.controller = new AbortController();
    update(entry, { status: "uploading", sentBytes: 0 });
    for (let attempt = 0; attempt <= retries; attempt += 1) {
      try {
        if (attempt > 0) {
          await sleep(pauseMs);
          const fresh = (await post(
            `${base}/${entry.photoId}/restart`,
            undefined,
            entry.controller.signal,
          )) as { uploadUrl: string };
          entry.uploadUrl = fresh.uploadUrl;
          update(entry, { sentBytes: 0 });
        }
        await send(entry, entry.uploadUrl ?? "");
        if (entry.removed) return;
        update(entry, { status: "done" });
        return;
      } catch {
        // Retried with a new link after a pause; failed after the last try.
        if (entry.removed) return;
      }
    }
    update(entry, { status: "failed" });
  }

  function pump(): void {
    for (const entry of entries) {
      if (running >= limit) return;
      if (entry.status !== "waiting") continue;
      running += 1;
      void run(entry).finally(() => {
        running -= 1;
        pump();
      });
    }
  }

  return {
    add(files) {
      const skipped: SkippedFile[] = [];
      const batch: Entry[] = [];
      for (const file of files) {
        if (file.size === 0) {
          skipped.push({ name: file.name, reason: "empty_file" });
          continue;
        }
        if (!isAcceptedPhotoFile(file.name, file.type)) {
          skipped.push({ name: file.name, reason: "unsupported_type" });
          continue;
        }
        batch.push({ id: nextId++, file, status: "waiting", sentBytes: 0 });
      }
      if (batch.length === 0) return skipped;
      entries = [...entries, ...batch];
      publish();
      void start(batch).then(pump);
      return skipped;
    },
    retry(id) {
      const entry = entries.find((item) => item.id === id);
      if (entry?.status !== "failed") return;
      update(entry, { status: "waiting", sentBytes: 0 });
      if (entry.photoId === undefined) {
        void start([entry]).then(pump);
        return;
      }
      // A new link first: the old one may have expired.
      void post(`${base}/${entry.photoId}/restart`)
        .then((fresh) => {
          entry.uploadUrl = (fresh as { uploadUrl: string }).uploadUrl;
        })
        .catch(() => {
          Object.assign(entry, { status: "failed" });
          publish();
        })
        .then(pump);
    },
    remove(id) {
      const entry = entries.find((item) => item.id === id);
      if (entry === undefined) return;
      entry.removed = true;
      entry.controller?.abort();
      entries = entries.filter((item) => item !== entry);
      if (entry.photoId !== undefined && entry.status !== "done") {
        void discard(entry.photoId);
      }
      publish();
    },
    items: () => entries,
  };
}
