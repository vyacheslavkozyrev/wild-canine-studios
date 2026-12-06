import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { ERROR_CODES } from "@wcs/core";
import { NextIntlClientProvider } from "next-intl";
import { useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminField, fieldId } from "../components/admin/form/field";
import { FormFooter } from "../components/admin/form/form-footer";
import { MessageBand } from "../components/admin/form/message-band";
import { SaveButton } from "../components/admin/form/save-button";
import {
  fieldOfPath,
  useAdminSave,
} from "../components/admin/form/use-admin-save";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";

// The shared pieces of the admin forms (F-08 screens 08–10) and `useAdminSave`.

const form = adminMessages.Admin.Form;
const errors: Record<string, string> = adminMessages.Admin.Errors;
const fetchMock = vi.fn<typeof fetch>();
const onSaved = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  onSaved.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function inAdmin(ui: ReactNode) {
  return render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      {ui}
    </NextIntlClientProvider>,
  );
}

const FIELDS = ["name", "email", "serviceArea.radiusMiles"];

/** A form built from the pieces, as the content forms use them. */
function TestForm() {
  const [values, setValues] = useState<Record<string, string>>({});
  const saving = useAdminSave<{ name: string }>({
    url: "/api/admin/content/studio",
    fields: FIELDS,
    onSaved,
  });
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void saving.save(values);
      }}
    >
      {saving.state === "saved" ? (
        <MessageBand tone="success">{form.saved}</MessageBand>
      ) : null}
      {FIELDS.map((field) => (
        <AdminField
          key={field}
          field={field}
          label={field}
          error={saving.fieldErrors[field]}
        >
          {(control) => (
            <input
              {...control}
              value={values[field] ?? ""}
              onChange={(event) =>
                setValues({ ...values, [field]: event.target.value })
              }
            />
          )}
        </AdminField>
      ))}
      {saving.formError === null ? null : (
        <MessageBand tone="error">{saving.formError}</MessageBand>
      )}
      <FormFooter backHref="/admin/content" backLabel="← Content">
        <SaveButton saving={saving.saving} />
      </FormFooter>
    </form>
  );
}

async function saveTyped(field: string, value: string) {
  inAdmin(<TestForm />);
  fireEvent.change(screen.getByLabelText(field), { target: { value } });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: form.save }));
  });
  return screen.getByLabelText(field) as HTMLInputElement;
}

describe("F-08 the shared form pieces", () => {
  it("F-08 AC-028 a field labels its control, says (optional), names its hint and its message", () => {
    inAdmin(
      <AdminField field="a.b" label="Town" hint="No @" optional error="Bad">
        {(control) => <textarea {...control} />}
      </AdminField>,
    );
    const area = screen.getByRole("textbox", { name: /Town/ });
    expect(area.id).toBe(fieldId("a.b"));
    expect(area.id).toBe("admin-field-a-b");
    expect(screen.getByText(form.optional)).toBeTruthy();
    expect(area.getAttribute("aria-invalid")).toBe("true");
    expect(area.getAttribute("aria-describedby")).toBe(
      `${area.id}-hint ${area.id}-error`,
    );
    expect(document.getElementById(`${area.id}-error`)?.textContent).toBe(
      "Bad",
    );
  });
});

describe("F-08 useAdminSave", () => {
  it("F-08 AC-027 sends the values to the admin route and reports the saved document", async () => {
    fetchMock.mockResolvedValue(Response.json({ name: "Studio" }));
    await saveTyped("name", "Studio");
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect([url, init?.method, init?.body]).toEqual([
      "/api/admin/content/studio",
      "PUT",
      JSON.stringify({ name: "Studio" }),
    ]);
    expect(screen.getByRole("status").textContent).toBe(form.saved);
    expect(onSaved).toHaveBeenCalledWith({ name: "Studio" });
    const back = screen.getByRole("link", { name: "← Content" });
    expect(back.getAttribute("href")).toBe("/admin/content");
  });

  it.each([
    ["invalid_email", ["email"], "email"],
    ["required", ["name"], "name"],
    [
      "invalid_count",
      ["serviceArea", "radiusMiles"],
      "serviceArea.radiusMiles",
    ],
  ])(
    "F-08 AC-028 %s is shown under its field, which gets focus and keeps the typed value",
    async (code, path, field) => {
      fetchMock.mockResolvedValue(
        Response.json({ error: code, path }, { status: 400 }),
      );
      const input = await saveTyped(field, "typed by hand");
      expect(document.activeElement).toBe(input);
      expect(input.getAttribute("aria-invalid")).toBe("true");
      expect(input.getAttribute("aria-describedby")).toBe(`${input.id}-error`);
      expect(document.getElementById(`${input.id}-error`)?.textContent).toBe(
        errors[code],
      );
      expect(input.value).toBe("typed by hand");
      expect(screen.queryByRole("status")).toBeNull();
    },
  );

  it.each([503, 500, 401])(
    "F-08 AC-029 a %s answer shows Couldn't save and keeps the typed values",
    async (status) => {
      fetchMock.mockResolvedValue(
        Response.json({ error: "unavailable" }, { status }),
      );
      const input = await saveTyped("email", "new@example.com");
      expect(screen.getByRole("alert").textContent).toBe(
        "Couldn't save. Please try again.",
      );
      expect(input.value).toBe("new@example.com");
      expect(screen.queryByRole("status")).toBeNull();
      expect(onSaved).not.toHaveBeenCalled();
    },
  );

  it("F-08 AC-029 a save that does not reach the site shows Couldn't save", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    await saveTyped("name", "Studio");
    expect(screen.getByRole("alert").textContent).toBe(form.failed);
  });

  it("F-08 AC-029 the button is disabled and says Saving… until the answer", async () => {
    let finish: (response: Response) => void = () => undefined;
    fetchMock.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    await saveTyped("name", "Studio");
    expect(screen.getByRole("button", { name: form.saving })).toHaveProperty(
      "disabled",
      true,
    );
    await act(async () => finish(Response.json({}, { status: 503 })));
    expect(screen.getByRole("button", { name: form.save })).toHaveProperty(
      "disabled",
      false,
    );
  });

  it.each([
    [400, { error: "unknown_field", path: ["street"] }, errors.invalid_input],
    [413, { error: "too_large" }, errors.too_large],
    [404, { error: "not_found" }, errors.not_found],
    [400, null, errors.invalid_input],
  ])(
    "F-08 AC-028 a %s refusal of no field of the form is the form's message",
    async (status, body, message) => {
      fetchMock.mockResolvedValue(Response.json(body, { status }));
      await saveTyped("name", "Studio");
      expect(screen.getByRole("alert").textContent).toBe(message);
      expect(document.querySelector("[aria-invalid]")).toBeNull();
    },
  );

  it.each([
    [["email"], "email"],
    [["serviceArea", "statement", "es"], "serviceArea.statement.es"],
    [["serviceArea", "statement"], "serviceArea.statement.en"],
    [["phone"], undefined],
    ["email", undefined],
  ])("F-08 AC-028 the refused path %j is the field %s", (path, field) => {
    const fields = [
      "email",
      "serviceArea.statement.en",
      "serviceArea.statement.es",
    ];
    expect(fieldOfPath(path, fields)).toBe(field);
  });
});

describe("F-08 AC-028 the admin messages of the error codes", () => {
  it("F-08 AC-028 every message is of a core code or the admin routes' too_large", () => {
    const known: readonly string[] = [...ERROR_CODES, "too_large"];
    expect(Object.keys(errors).filter((code) => !known.includes(code))).toEqual(
      [],
    );
  });
});
