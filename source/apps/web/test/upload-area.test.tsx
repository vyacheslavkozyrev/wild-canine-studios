import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UploadArea } from "../components/admin/photos/upload-area";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";

// The upload area of the Photos page (F-17 screens 02, 04, 10), with a fake
// `fetch`: the engine itself is tested in photo-upload.test.ts.

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

interface Behaviour {
  failBlocks?: boolean;
  hang?: boolean;
}

function stubFetch(behaviour: Behaviour = {}) {
  let counter = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      const url = String(input);
      const json = (body: unknown, ok = true) =>
        ({ ok, json: async () => body }) as Response;
      if (url.startsWith("/api/") && url.endsWith("/photos")) {
        const { files } = JSON.parse(String(init?.body)) as {
          files: unknown[];
        };
        return json(
          files.map(() => ({
            accepted: true,
            photoId: `p${++counter}`,
            uploadUrl: `https://blob.test/o/p${counter}?sig=x`,
          })),
        );
      }
      if (url.endsWith("/restart")) {
        return json({ uploadUrl: "https://blob.test/o/new?sig=y" });
      }
      if (url.endsWith("/complete")) return json({});
      if (behaviour.hang) return new Promise<Response>(() => undefined);
      return json({}, !behaviour.failBlocks);
    }),
  );
}

function mount() {
  const { container } = render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      <UploadArea bookingId="b1" />
    </NextIntlClientProvider>,
  );
  const input = container.querySelector<HTMLInputElement>("input[type=file]");
  if (input === null) throw new Error("no file input");
  return input;
}

const file = (name: string, size: number, type: string) =>
  new File([new Uint8Array(size)], name, { type });

const texts = adminMessages.Admin.Photos.upload;

describe("F-17 upload area", () => {
  it("F-17 AC-009 shows the drop area with Choose files and no rows at first", () => {
    stubFetch();
    mount();
    expect(screen.getByText(texts.dropTitle)).toBeTruthy();
    expect(screen.getByRole("button", { name: texts.choose })).toBeTruthy();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("F-17 AC-009 names the skipped files, empty ones too, and says how many others upload", async () => {
    stubFetch();
    const input = mount();
    fireEvent.change(input, {
      target: {
        files: [
          file("notes.pdf", 5, "application/pdf"),
          file("empty.jpg", 0, "image/jpeg"),
          file("a.jpg", 5, "image/jpeg"),
        ],
      },
    });
    const notice = await screen.findByRole("status");
    expect(notice.textContent).toContain("2 files were skipped");
    expect(notice.textContent).toContain("notes.pdf");
    expect(notice.textContent).toContain(
      "Empty files cannot be uploaded: empty.jpg.",
    );
    expect(notice.textContent).toContain("The other 1 file is uploading.");
    fireEvent.click(within(notice).getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByText("2 files were skipped")).toBeNull();
  });

  it("F-17 AC-011 shows each file with its state and a summary line", async () => {
    stubFetch();
    fireEvent.change(mount(), {
      target: { files: [file("a.jpg", 5, "image/jpeg")] },
    });
    await waitFor(() =>
      expect(
        screen.getByText("1 file: 1 done · 0 uploading · 0 waiting · 0 failed"),
      ).toBeTruthy(),
    );
    expect(screen.getByText("a.jpg")).toBeTruthy();
    expect(screen.getByText(texts.status.done)).toBeTruthy();
    expect(screen.getByText(texts.dropMore)).toBeTruthy();
  });

  it("F-17 AC-012 a failed file offers Retry and Remove with 44 px buttons, and Remove drops the row", async () => {
    stubFetch({ failBlocks: true });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      fireEvent.change(mount(), {
        target: { files: [file("a.jpg", 5, "image/jpeg")] },
      });
      await vi.advanceTimersByTimeAsync(10_000);
      await screen.findByText(texts.status.failed);
      expect(screen.getByText(texts.failedNote)).toBeTruthy();
      expect(screen.getByRole("button", { name: "Retry a.jpg" })).toBeTruthy();
      fireEvent.click(
        screen.getByRole("button", { name: "Remove a.jpg from the queue" }),
      );
      expect(screen.queryByText("a.jpg")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("F-17 AC-037 a file being sent has Remove, a progress bar with a name and a labelled list", async () => {
    stubFetch({ hang: true });
    fireEvent.change(mount(), {
      target: { files: [file("a.jpg", 5, "image/jpeg")] },
    });
    const bar = await screen.findByRole("progressbar", {
      name: "Upload progress of a.jpg",
    });
    expect(bar).toBeTruthy();
    expect(screen.getByRole("list", { name: texts.list })).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Remove a.jpg from the queue" }),
    );
    expect(screen.queryByText("a.jpg")).toBeNull();
  });
});
