import { describe, expect, it } from "vitest";
import {
  PAGE_TEXT_IDS,
  validatePageTextDocument,
  validateStudioSettingsDocument,
} from "../src/index";

const settings = {
  id: "studioSettings",
  type: "studioSettings",
  name: "Wild Canine Studios",
  email: "info@wildcaninestudios.com",
  ownerFirstName: "Timofey",
  siteUrl: "https://wildcaninestudios.com",
  phone: "",
  instagramHandle: "",
  serviceArea: {
    baseCity: "Buffalo Grove",
    baseState: "IL",
    radiusMiles: 30,
    statement: { en: "Sessions on location.", es: "Sesiones en el lugar." },
  },
  updatedAt: "2026-12-05T10:00:00.000Z",
};

const pageText = {
  id: "about",
  type: "pageText",
  body: { en: "# About\n\nText.\n", es: "# Acerca de\n\nTexto.\n" },
  updatedAt: "2026-12-05T10:00:00-06:00",
};

/** `base` with the value at `path` replaced, or removed when `undefined`. */
function withField(
  base: Record<string, unknown>,
  path: readonly string[],
  value: unknown,
): Record<string, unknown> {
  const [key, ...rest] = path;
  if (key === undefined) return base;
  if (rest.length > 0) {
    const inner = base[key] as Record<string, unknown>;
    return { ...base, [key]: withField(inner, rest, value) };
  }
  if (value === undefined) {
    return Object.fromEntries(
      Object.entries(base).filter(([name]) => name !== key),
    );
  }
  return { ...base, [key]: value };
}

describe("F-07 studio settings document", () => {
  it.each([
    [[], undefined],
    [["phone"], "+1 (847) 555-0100"],
    [["instagramHandle"], "wild.canine_studios"],
    [["siteUrl"], "https://develop.wildcaninestudios.com"],
    [["siteUrl"], "https://example.com/studio"],
    [["serviceArea", "radiusMiles"], 1],
  ] as const)("F-07 AC-001 accepts %j = %j", (path, value) => {
    const input = path.length ? withField(settings, path, value) : settings;
    expect(validateStudioSettingsDocument(input)).toEqual({
      ok: true,
      value: input,
    });
  });

  it.each([
    [["id"], undefined, "required"],
    [["id"], "settings", "unknown_id"],
    [["type"], undefined, "required"],
    [["type"], "pageText", "invalid_document_type"],
    [["name"], "  ", "required"],
    [["name"], undefined, "required"],
    [["email"], "", "required"],
    [["email"], "info.wildcaninestudios.com", "invalid_email"],
    [["email"], "info@studio", "invalid_email"],
    [["ownerFirstName"], "", "required"],
    [["siteUrl"], undefined, "required"],
    [["siteUrl"], "http://wildcaninestudios.com", "invalid_url"],
    [["siteUrl"], "https://wildcaninestudios.com/", "invalid_url"],
    [["siteUrl"], "wildcaninestudios.com", "invalid_url"],
    [["siteUrl"], "https://wild canine.com", "invalid_url"],
    [["phone"], undefined, "required"],
    [["phone"], "call me", "invalid_phone"],
    [["instagramHandle"], undefined, "required"],
    [["instagramHandle"], "@wildcanine", "invalid_handle"],
    [["instagramHandle"], "wild canine", "invalid_handle"],
    [["serviceArea"], undefined, "required"],
    [["serviceArea", "baseCity"], "", "required"],
    [["serviceArea", "baseState"], " ", "required"],
    [["serviceArea", "radiusMiles"], 0, "invalid_count"],
    [["serviceArea", "radiusMiles"], -5, "invalid_count"],
    [["serviceArea", "radiusMiles"], 12.5, "invalid_count"],
    [["serviceArea", "radiusMiles"], "30", "invalid_count"],
    [["serviceArea", "statement"], undefined, "required"],
    [["serviceArea", "statement", "en"], "", "required"],
    [["serviceArea", "statement", "es"], "  ", "required"],
    [["updatedAt"], undefined, "required"],
    [["updatedAt"], "2026-12-05", "invalid_time"],
    [["updatedAt"], "2026-12-05T10:00:00", "invalid_time"],
  ] as const)(
    "F-07 AC-002 refuses %j = %j with %s and the path",
    (path, value, code) => {
      const result = validateStudioSettingsDocument(
        withField(settings, path, value),
      );
      expect(result).toEqual({ ok: false, error: { code, path } });
    },
  );

  it.each([
    [["streetAddress"], "123 Main St"],
    [["postalCode"], "60089"],
    [["serviceArea", "streetAddress"], "123 Main St"],
    [["serviceArea", "zip"], "60089"],
  ] as const)(
    "F-07 AC-002 refuses a street address or postal code at %j",
    (path, value) => {
      const result = validateStudioSettingsDocument(
        withField(settings, path, value),
      );
      expect(result).toEqual({
        ok: false,
        error: { code: "unknown_field", path },
      });
    },
  );

  it("F-07 AC-002 refuses input that is not an object", () => {
    expect(validateStudioSettingsDocument(null)).toEqual({
      ok: false,
      error: { code: "required", path: [] },
    });
  });

  it("F-07 AC-002 never puts the refused value in the error", () => {
    const secret = "@a-value-that-must-not-leak";
    const result = validateStudioSettingsDocument(
      withField(settings, ["instagramHandle"], secret),
    );
    expect(JSON.stringify(result)).not.toContain(secret);
  });
});

describe("F-07 page text document", () => {
  it.each(PAGE_TEXT_IDS.map((id) => [id]))(
    "F-07 AC-001 accepts the page part %s",
    (id) => {
      const input = { ...pageText, id };
      expect(validatePageTextDocument(input)).toEqual({
        ok: true,
        value: input,
      });
    },
  );

  it("F-07 AC-001 keeps the Markdown body as written", () => {
    const body = { en: "\n# Title\n\n- item\n", es: "  # Título\n" };
    expect(validatePageTextDocument({ ...pageText, body })).toEqual({
      ok: true,
      value: { ...pageText, body },
    });
  });

  it.each([
    [["id"], undefined, "required"],
    [["id"], "pricing", "unknown_id"],
    [["id"], "Home", "unknown_id"],
    [["type"], undefined, "required"],
    [["type"], "studioSettings", "invalid_document_type"],
    [["body"], undefined, "required"],
    [["body", "en"], undefined, "required"],
    [["body", "en"], "", "required"],
    [["body", "es"], " \n ", "required"],
    [["body", "es"], 3, "required"],
    [["updatedAt"], undefined, "required"],
    [["updatedAt"], "yesterday", "invalid_time"],
  ] as const)(
    "F-07 AC-002 refuses %j = %j with %s and the path",
    (path, value, code) => {
      const result = validatePageTextDocument(withField(pageText, path, value));
      expect(result).toEqual({ ok: false, error: { code, path } });
    },
  );
});
