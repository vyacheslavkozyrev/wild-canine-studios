"use client";

import { AdminField, type AdminFieldProps } from "./field";

// A one-line text field of the admin forms (F-08 screens 08–10), built on
// the labelled field: the value is the form's, as typed.
export function AdminTextInput(
  props: Omit<AdminFieldProps, "children"> & {
    readonly value: string;
    readonly onChange: (value: string) => void;
  },
) {
  const { value, onChange, ...field } = props;
  return (
    <AdminField {...field}>
      {(control) => (
        <input
          {...control}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </AdminField>
  );
}
