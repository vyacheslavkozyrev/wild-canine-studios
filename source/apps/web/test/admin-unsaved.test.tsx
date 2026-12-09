import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { signOut } from "next-auth/react";
import { NextIntlClientProvider } from "next-intl";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FormFooter } from "../components/admin/form/form-footer";
import { useUnsavedChanges } from "../components/admin/form/unsaved-changes";
import { AdminFrame } from "../components/admin/frame/admin-frame";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";

// Leaving an admin form with unsaved edits (F-08 AC-050).

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  usePathname: () => "/admin/content/studio",
}));
vi.mock("next-auth/react", () => ({ signOut: vi.fn() }));

const texts = adminMessages.Admin.Unsaved;
const frame = adminMessages.Admin.Frame;

/** The links whose clicks went on past the leave guard. */
let followed: string[] = [];
function onDocumentClick(event: MouseEvent) {
  if (event.target instanceof HTMLAnchorElement) {
    followed.push(event.target.getAttribute("href") ?? "");
    // jsdom cannot load another document.
    event.preventDefault();
  }
}

beforeEach(() => {
  followed = [];
  vi.mocked(signOut).mockReset();
  document.addEventListener("click", onDocumentClick);
});

afterEach(() => {
  document.removeEventListener("click", onDocumentClick);
  cleanup();
});

/** A form as the content forms use it: dirty once a value is typed. */
function EditForm() {
  const [value, setValue] = useState("Timofey");
  useUnsavedChanges(value !== "Timofey");
  return (
    <form>
      <input
        aria-label="name"
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
      <FormFooter backHref="/admin/content" backLabel="← Content">
        {null}
      </FormFooter>
    </form>
  );
}

function renderForm() {
  return render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      <AdminFrame name="Timofey">
        <EditForm />
      </AdminFrame>
    </NextIntlClientProvider>,
  );
}

function type(value: string) {
  fireEvent.change(screen.getByRole("textbox", { name: "name" }), {
    target: { value },
  });
}

function dialog(): HTMLElement | null {
  return screen.queryByRole("alertdialog");
}

/** The account of the top bar (the phone menu's copy shows only when open). */
function topBar(): HTMLElement {
  const header = document.querySelector("header");
  if (header === null) throw new Error("No top bar");
  return header;
}

const leaving: [string, () => HTMLElement, string][] = [
  [
    "the Back link",
    () => screen.getByRole("link", { name: "← Content" }),
    "/admin/content",
  ],
  [
    "a navigation entry",
    () =>
      within(
        screen.getByRole("navigation", { name: frame.navigationLabel }),
      ).getByRole("link", { name: adminMessages.Admin.Sections.dashboard }),
    "/admin",
  ],
  [
    "View site",
    () => within(topBar()).getByRole("link", { name: frame.viewSite }),
    "/",
  ],
];

describe("F-08 AC-050 leaving with unsaved edits", () => {
  it.each(leaving)(
    "F-08 AC-050 %s asks Leave without saving? with Stay focused, and Stay keeps the page and the typed values",
    (_case, link, href) => {
      renderForm();
      type("Tim");
      const target = link();
      target.focus();
      fireEvent.click(target);
      const asked = dialog();
      if (asked === null) throw new Error("Nothing asked");
      expect(followed).toEqual([]);
      expect(asked.getAttribute("aria-modal")).toBe("true");
      expect(within(asked).getByRole("heading").textContent).toBe(texts.title);
      expect(asked.textContent).toContain(texts.text);
      const stay = within(asked).getByRole("button", { name: texts.stay });
      expect(document.activeElement).toBe(stay);
      fireEvent.click(stay);
      expect(dialog()).toBeNull();
      expect(followed).toEqual([]);
      expect(document.activeElement).toBe(target);
      expect(
        (screen.getByRole("textbox", { name: "name" }) as HTMLInputElement)
          .value,
      ).toBe("Tim");
      expect(target.getAttribute("href")).toBe(href);
    },
  );

  it.each(leaving)(
    "F-08 AC-050 %s goes on after Leave",
    (_case, link, href) => {
      renderForm();
      type("Tim");
      fireEvent.click(link());
      const asked = dialog();
      if (asked === null) throw new Error("Nothing asked");
      fireEvent.click(within(asked).getByRole("button", { name: texts.leave }));
      expect(dialog()).toBeNull();
      expect(followed).toEqual([href]);
    },
  );

  it.each(leaving)(
    "F-08 AC-050 %s asks nothing with no unsaved edits",
    (_case, link, href) => {
      renderForm();
      fireEvent.click(link());
      expect(dialog()).toBeNull();
      expect(followed).toEqual([href]);
    },
  );

  it("F-08 AC-050 Sign out asks first and signs out only after Leave", () => {
    renderForm();
    type("Tim");
    fireEvent.click(
      within(topBar()).getByRole("button", { name: frame.signOut }),
    );
    const asked = dialog();
    if (asked === null) throw new Error("Nothing asked");
    expect(signOut).not.toHaveBeenCalled();
    fireEvent.click(within(asked).getByRole("button", { name: texts.leave }));
    expect(signOut).toHaveBeenCalledOnce();
  });

  it("F-08 AC-050 Sign out with no unsaved edits signs out at once", () => {
    renderForm();
    fireEvent.click(
      within(topBar()).getByRole("button", { name: frame.signOut }),
    );
    expect(dialog()).toBeNull();
    expect(signOut).toHaveBeenCalledOnce();
  });

  it("F-08 AC-050 typing the saved value back asks nothing", () => {
    renderForm();
    type("Tim");
    type("Timofey");
    fireEvent.click(screen.getByRole("link", { name: "← Content" }));
    expect(dialog()).toBeNull();
  });

  it("F-08 AC-050 Escape stays and does not close the open phone menu", () => {
    renderForm();
    type("Tim");
    const menu = screen.getByRole("button", { name: frame.menu });
    fireEvent.click(menu);
    fireEvent.click(
      screen.getByRole("link", { name: adminMessages.Admin.Sections.content }),
    );
    const asked = dialog();
    if (asked === null) throw new Error("Nothing asked");
    fireEvent.keyDown(within(asked).getByRole("button", { name: texts.stay }), {
      key: "Escape",
    });
    expect(dialog()).toBeNull();
    expect(followed).toEqual([]);
    expect(menu.getAttribute("aria-expanded")).toBe("true");
  });

  it("F-08 AC-050 Tab keeps the focus inside the question", () => {
    renderForm();
    type("Tim");
    fireEvent.click(screen.getByRole("link", { name: "← Content" }));
    const asked = dialog();
    if (asked === null) throw new Error("Nothing asked");
    fireEvent.keyDown(asked, { key: "Tab" });
    expect(document.activeElement?.textContent).toBe(texts.leave);
    fireEvent.keyDown(asked, { key: "Tab" });
    expect(document.activeElement?.textContent).toBe(texts.stay);
  });

  it("F-08 AC-050 a click that opens a new tab is not asked about", () => {
    renderForm();
    type("Tim");
    fireEvent.click(screen.getByRole("link", { name: "← Content" }), {
      metaKey: true,
    });
    expect(dialog()).toBeNull();
  });
});

describe("F-08 AC-050 closing or reloading the tab", () => {
  function unload(): boolean {
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  }

  it("F-08 AC-050 triggers the browser's prompt only while edits are unsaved", () => {
    const { unmount } = renderForm();
    expect(unload()).toBe(false);
    type("Tim");
    expect(unload()).toBe(true);
    type("Timofey");
    expect(unload()).toBe(false);
    type("Tim");
    unmount();
    expect(unload()).toBe(false);
  });

  it("F-08 AC-050 no prompt after Leave was chosen", () => {
    renderForm();
    type("Tim");
    fireEvent.click(
      within(topBar()).getByRole("link", { name: frame.viewSite }),
    );
    const asked = dialog();
    if (asked === null) throw new Error("Nothing asked");
    fireEvent.click(within(asked).getByRole("button", { name: texts.leave }));
    expect(unload()).toBe(false);
  });
});

describe("F-13 AC-016 two forms on one page", () => {
  it("F-13 AC-016 a clean form does not hide another form's unsaved edits", () => {
    render(
      <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
        <AdminFrame name="Timofey">
          <EditForm />
          <CleanForm />
        </AdminFrame>
      </NextIntlClientProvider>,
    );
    type("Tim");
    fireEvent.click(screen.getByRole("link", { name: "← Content" }));
    expect(dialog()).not.toBeNull();
  });
});

/** A second form on the page that never has edits. */
function CleanForm() {
  useUnsavedChanges(false);
  return null;
}
