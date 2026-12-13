import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PhotoList } from "../components/admin/photos/photo-list";
import type { PhotoListData } from "../components/admin/photos/use-photo-refresh";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";

// The remove dialog of the photo list (F-17 screen 05).

const texts = adminMessages.Admin.Photos.list;
const row = (id: string) => ({
  id,
  fileName: `${id}.jpg`,
  sizeBytes: 1024,
  state: "ready" as const,
  canRetry: false,
});
const data = (...ids: string[]): PhotoListData => ({
  counts: {
    total: ids.length,
    ready: ids.length,
    processing: 0,
    uploading: 0,
    failed: 0,
  },
  rows: ids.map(row),
});
const show = (
  onRemove: ((id: string) => Promise<boolean>) | undefined,
  initial = data("IMG_1", "IMG_2"),
) => (
  <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
    <PhotoList
      bookingId="b1"
      initial={initial}
      pageSize={20}
      refreshKey={0}
      onRemove={onRemove}
    />
  </NextIntlClientProvider>
);

afterEach(cleanup);

describe("F-17 remove dialog", () => {
  it("F-17 AC-037 asks first, naming the photo, and removes nothing until confirmed", () => {
    const onRemove = vi.fn(async () => true);
    render(show(onRemove));
    fireEvent.click(screen.getByLabelText("Remove IMG_2.jpg"));
    const dialog = screen.getByRole("alertdialog");
    expect(dialog.textContent).toContain("Remove IMG_2.jpg?");
    expect(dialog.textContent).toContain("It cannot be undone.");
    expect(dialog.textContent).toContain("only until the gallery is published");
    expect(onRemove).not.toHaveBeenCalled();
  });

  it("F-17 AC-037 confirming removes that one photo", async () => {
    const onRemove = vi.fn(async () => true);
    render(show(onRemove));
    fireEvent.click(screen.getByLabelText("Remove IMG_2.jpg"));
    await act(async () => {
      fireEvent.click(screen.getByText(texts.removeDialog.confirm));
    });
    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(onRemove).toHaveBeenCalledWith("IMG_2");
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("F-17 AC-037 Cancel closes it, removes nothing and returns the focus to the photo's Remove button", () => {
    const onRemove = vi.fn(async () => true);
    render(show(onRemove));
    const button = screen.getByLabelText("Remove IMG_1.jpg");
    fireEvent.click(button);
    fireEvent.click(screen.getByText(texts.removeDialog.cancel));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(onRemove).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(button);
  });

  it("F-17 AC-037 Escape cancels and returns the focus", () => {
    const onRemove = vi.fn(async () => true);
    render(show(onRemove));
    const button = screen.getByLabelText("Remove IMG_1.jpg");
    fireEvent.click(button);
    fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Escape" });
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(onRemove).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(button);
  });

  it("F-17 AC-037 Tab stays inside the dialog", () => {
    render(show(vi.fn(async () => true)));
    fireEvent.click(screen.getByLabelText("Remove IMG_1.jpg"));
    const confirm = screen.getByText(texts.removeDialog.confirm);
    confirm.focus();
    fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Tab" });
    expect(document.activeElement).toBe(
      screen.getByText(texts.removeDialog.cancel),
    );
  });

  it("F-17 AC-043 has one Remove per photo and no bulk remove", () => {
    render(show(vi.fn(async () => true)));
    expect(screen.getAllByText(texts.remove)).toHaveLength(2);
    expect(screen.queryByText(/remove (all|selected)/i)).toBeNull();
  });

  it("F-17 AC-041 a read-only list has no Remove and no dialog", () => {
    render(show(undefined));
    expect(screen.getByText("IMG_1.jpg")).toBeDefined();
    expect(screen.queryByText(texts.remove)).toBeNull();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });
});
