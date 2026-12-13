import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PhotoList } from "../components/admin/photos/photo-list";
import {
  REFRESH_MS,
  type PhotoListData,
  type PhotoListRow,
} from "../components/admin/photos/use-photo-refresh";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";

// The photo list of the Photos page (F-17 screens 03, 10).

const texts = adminMessages.Admin.Photos;
const row = (over: Partial<PhotoListRow>): PhotoListRow => ({
  id: "p1",
  fileName: "IMG_1.jpg",
  sizeBytes: 2 * 1024 * 1024,
  state: "ready",
  canRetry: false,
  ...over,
});
const data = (rows: PhotoListRow[], total = rows.length): PhotoListData => ({
  counts: {
    total,
    ready: rows.filter((r) => r.state === "ready").length,
    processing: rows.filter((r) => r.state === "processing").length,
    uploading: rows.filter((r) => r.state === "uploading").length,
    failed: rows.filter((r) => r.state === "failed").length,
  },
  rows,
});

const fetchMock = vi.fn();
const show = (
  initial: PhotoListData,
  onRemove: (id: string) => Promise<boolean> = async () => true,
  refreshKey = 0,
) => (
  <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
    <PhotoList
      bookingId="b1"
      initial={initial}
      pageSize={20}
      refreshKey={refreshKey}
      onRemove={onRemove}
    />
  </NextIntlClientProvider>
);
const answer = (body: unknown, ok = true) =>
  Promise.resolve({ ok, json: async () => body } as Response);

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("PhotoList", () => {
  it("F-17 AC-030 AC-031 shows the counts, a thumbnail through the admin route for a ready photo only, and the state in words", () => {
    render(
      show(
        data([
          row({}),
          row({ id: "p2", fileName: "b.jpg", state: "processing" }),
          row({
            id: "p3",
            fileName: "c.jpg",
            state: "failed",
            reason: "not_an_image",
          }),
        ]),
      ),
    );
    expect(
      screen.getByText(
        "3 photos: 1 ready · 1 processing · 0 uploading · 1 failed",
      ),
    ).toBeDefined();
    const img = screen.getByRole("img");
    expect(img.getAttribute("src")).toBe(
      "/api/admin/bookings/b1/photos/p1/preview",
    );
    expect(screen.getAllByRole("img")).toHaveLength(1);
    expect(screen.getByText(texts.list.status.processing)).toBeDefined();
    expect(screen.getByText(texts.list.processingNote)).toBeDefined();
    expect(screen.getByText(texts.reason.not_an_image)).toBeDefined();
  });

  it("F-17 AC-032 shows a stale upload as failed with its reason and no Retry preview", () => {
    render(
      show(
        data([
          row({
            state: "failed",
            reason: "upload_incomplete",
            canRetry: false,
          }),
        ]),
      ),
    );
    expect(screen.getByText(texts.reason.upload_incomplete)).toBeDefined();
    expect(screen.queryByText(texts.list.retryPreview)).toBeNull();
    expect(screen.getByText(texts.list.remove)).toBeDefined();
  });

  it("F-17 AC-033 offers Retry preview only where canRetry, and queues it", async () => {
    fetchMock.mockImplementation(() =>
      answer(data([row({ state: "processing" })])),
    );
    render(
      show(
        data([
          row({ state: "failed", reason: "preview_failed", canRetry: true }),
          row({
            id: "p2",
            state: "failed",
            reason: "original_missing",
            canRetry: false,
          }),
        ]),
      ),
    );
    expect(screen.getAllByText(texts.list.retryPreview)).toHaveLength(1);
    expect(screen.getByText(texts.list.previewFailed)).toBeDefined();
    await act(async () => {
      fireEvent.click(screen.getByText(texts.list.retryPreview));
    });
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "/api/admin/bookings/b1/photos/p1/retry-preview",
    );
  });

  it("F-17 AC-039 shows a banner with Remove again when a removal fails, and clears it when it works", async () => {
    const onRemove = vi
      .fn()
      .mockResolvedValueOnce(false)
      .mockResolvedValue(true);
    render(show(data([row({})]), onRemove));
    fireEvent.click(screen.getByLabelText("Remove IMG_1.jpg"));
    await act(async () => {
      fireEvent.click(screen.getByText(texts.list.removeDialog.confirm));
    });
    expect(onRemove).toHaveBeenCalledWith("p1");
    expect(screen.getByRole("alert").textContent).toContain(
      "IMG_1.jpg was not removed",
    );
    await act(async () => {
      fireEvent.click(screen.getByText(texts.list.removeAgain));
    });
    expect(onRemove).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("F-17 AC-035 pages 20 rows at a time with Next and Previous", async () => {
    fetchMock.mockImplementation(() =>
      answer(data([row({ id: "p21", fileName: "second.jpg" })], 25)),
    );
    render(show(data([row({})], 25)));
    expect(screen.getByText("Page 1 of 2")).toBeDefined();
    expect(
      (screen.getByText(texts.list.previous) as HTMLButtonElement).disabled,
    ).toBe(true);
    await act(async () => {
      fireEvent.click(screen.getByText(texts.list.next));
    });
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "/api/admin/bookings/b1/photos?page=2",
    );
    expect(screen.getByText("second.jpg")).toBeDefined();
    expect(screen.getByText("Page 2 of 2")).toBeDefined();
  });

  it("F-17 AC-030 refreshes while a photo is working and stops when none is", async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(() =>
      answer(data([row({ fileName: "done.jpg" })])),
    );
    render(show(data([row({ state: "processing" })])));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(REFRESH_MS);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByText("done.jpg")).toBeDefined();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(REFRESH_MS * 3);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("F-17 AC-030 does not stack a read on one that has not answered", async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(() => new Promise<Response>(() => {}));
    render(show(data([row({ state: "processing" })])));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(REFRESH_MS * 4);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("F-17 AC-030 reads again when a file finishes uploading", async () => {
    fetchMock.mockImplementation(() =>
      answer(data([row({ fileName: "new.jpg" })])),
    );
    const { rerender } = render(show(data([row({})]), undefined, 0));
    rerender(show(data([row({})]), undefined, 1));
    await act(async () => {});
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByText("new.jpg")).toBeDefined();
  });

  it("F-17 AC-030 says so when there are no photos", () => {
    render(show(data([])));
    expect(screen.getByText(texts.empty)).toBeDefined();
  });
});
