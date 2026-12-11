import type { z } from "zod";
import { ERROR_CODES, err, ok, type ErrorCode, type Result } from "./result.js";

function isErrorCode(message: string): message is ErrorCode {
  return (ERROR_CODES as readonly string[]).includes(message);
}

/**
 * Parses `input` with a schema whose issue messages are error codes. The first
 * issue becomes the error: its code and path only, never the value (F-04 D6).
 */
export function parseWith<T>(schema: z.ZodType<T>, input: unknown): Result<T> {
  const parsed = schema.safeParse(input);
  if (parsed.success) return ok(parsed.data);
  const issue = parsed.error.issues[0];
  const code =
    issue && isErrorCode(issue.message) ? issue.message : "invalid_input";
  const path = (issue?.path ?? []).filter(
    (key): key is string | number => typeof key !== "symbol",
  );
  return err(code, path);
}

/** A safe whole number greater than zero. */
export function isPositiveWhole(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) > 0;
}
