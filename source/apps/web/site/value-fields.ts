/** The value fields a page text may name (F-06 D5), filled from the catalog,
 * the service area and the studio settings. */
export const VALUE_FIELDS = [
  "deposit",
  "extraPhoto",
  "deliveryDays",
  "galleryDays",
  "restoringFee",
  "referralPercent",
  "sessionMinutes",
  "radiusMiles",
  "email",
  "phone",
  "instagram",
] as const;

export type ValueField = (typeof VALUE_FIELDS)[number];

/** The values for the fields of a text; a field the text names must be set. */
export type ValueFields = Readonly<Partial<Record<ValueField, string>>>;

const VALUE_FIELD = /\{\{\s*([^{}\s]*)\s*\}\}/g;

function isValueField(name: string): name is ValueField {
  return (VALUE_FIELDS as readonly string[]).includes(name);
}

/**
 * Replaces each `{{field}}` with its value; fails naming the field when it is
 * unknown or has no value, so a text never shows an empty or raw field.
 */
export function fillValueFields(
  body: string,
  values: ValueFields,
  file = "content",
): string {
  const filled = body.replace(VALUE_FIELD, (_, name: string) => {
    if (!isValueField(name)) {
      throw new Error(`${file}: unknown value field "${name}"`);
    }
    const value = values[name];
    if (value === undefined || value.trim() === "") {
      throw new Error(`${file}: value field "${name}" has no value`);
    }
    return value;
  });
  if (filled.includes("{{") || filled.includes("}}")) {
    throw new Error(`${file}: a value field is not closed or not opened`);
  }
  return filled;
}
