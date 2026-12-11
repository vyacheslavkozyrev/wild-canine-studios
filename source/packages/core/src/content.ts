import { z } from "zod";
import type { CalendarDate } from "./calendar.js";
import type { Result } from "./result.js";
import { parseWith } from "./validate.js";

export const POLICY_STATUSES = ["draft", "reviewed"] as const;
export type PolicyStatus = (typeof POLICY_STATUSES)[number];

/** The front matter of a policy content file (F-06 D6). */
export interface PolicyFrontMatter {
  readonly title: string;
  /** `v` followed by numbers, such as `v0.1`. */
  readonly version: string;
  readonly status: PolicyStatus;
  readonly updated: CalendarDate;
}

const VERSION = /^v\d+(\.\d+)*$/;

/** `required` when the field is absent, otherwise `code`. */
function missingOr(code: "invalid_status" | "invalid_date") {
  return (issue: { readonly input?: unknown }) =>
    issue.input === undefined ? "required" : code;
}

/**
 * The front matter schema of a policy file; an error names the field in its
 * path (`["version"]`), never the value.
 */
export const policyFrontMatterSchema = z.object({
  title: z.string("required").trim().min(1, "required"),
  version: z.string("required").regex(VERSION, "invalid_version"),
  status: z.enum(POLICY_STATUSES, { error: missingOr("invalid_status") }),
  updated: z.iso.date({ error: missingOr("invalid_date") }),
});

export function validatePolicyFrontMatter(
  input: unknown,
): Result<PolicyFrontMatter> {
  return parseWith(policyFrontMatterSchema, input);
}
