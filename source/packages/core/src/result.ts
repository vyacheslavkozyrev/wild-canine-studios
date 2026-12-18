/**
 * Stable error codes returned by `core` rules. A code names what is wrong;
 * it never carries the submitted value (architecture.md §3, F-04 D6).
 */
export const ERROR_CODES = [
  "invalid_input",
  "invalid_amount",
  "below_minimum",
  "invalid_percent",
  "invalid_time",
  "invalid_date",
  "invalid_days",
  "invalid_hours",
  "invalid_count",
  "invalid_text",
  "price_below_deposit",
  "last_active_service",
  "invalid_order",
  "availability_fixed",
  "field_fixed",
  "service_id_taken",
  "service_inactive",
  "holiday_slot_required",
  "holiday_slot_not_allowed",
  "preferred_times_required",
  "preferred_times_not_allowed",
  "referral_code_invalid",
  "referral_code_duplicate",
  "payout_exceeds_owed",
  "slot_change_invalid",
  "slot_not_free",
  "holiday_date_not_published",
  "slot_started",
  "release_choice_required",
  "partner_name_required",
  "partner_name_not_allowed",
  "already_signed",
  "link_closed",
  "transition_not_allowed",
  "actor_not_allowed",
  "client_release_missing",
  "deposit_deadline_not_reached",
  "client_reschedule_used",
  "client_reschedule_too_late",
  "gallery_not_closed",
  "storage_period_over",
  "removal_reason_invalid",
  "required",
  "too_long",
  "too_short",
  "invalid_email",
  "invalid_phone",
  "duplicate_email",
  "invalid_language",
  "time_in_past",
  "date_choice_required",
  "date_choice_conflict",
  "consent_required",
  "rules_not_accepted",
  "age_not_confirmed",
  "agreed_time_not_allowed",
  "photo_id_duplicate",
  "photo_not_in_gallery",
  "invalid_rating",
  "invalid_version",
  "invalid_status",
  "invalid_url",
  "invalid_handle",
  "invalid_document_type",
  "unknown_id",
  "unknown_field",
  "draft_exists",
  "version_not_greater",
  "not_a_draft",
  "not_found",
  "multiple_published",
  "invalid_legal_review",
  "unsupported_type",
  "too_large",
  "too_small",
  "invalid_image",
  "schedule_locked",
  "date_taken",
  "has_held_or_booked_slots",
  "slot_not_closable",
  "duplicate_name",
  "last_filter",
  "filter_in_use",
  "filters_unknown",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

/** Where the error is in the input, e.g. `["pets", 0, "name"]`. */
export type FieldPath = readonly (string | number)[];

export interface DomainError {
  readonly code: ErrorCode;
  readonly path?: FieldPath;
}

export type Result<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: DomainError };

export function ok<T>(value: T): Result<T> {
  return { ok: true, value };
}

export function err<T = never>(code: ErrorCode, path?: FieldPath): Result<T> {
  return { ok: false, error: path === undefined ? { code } : { code, path } };
}
