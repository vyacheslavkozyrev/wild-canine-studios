"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { FieldErrors } from "./field-error";
import type {
  BookingFormState,
  FormService,
  FormSlot,
  FormTexts,
} from "./form-types";
import { slotKey } from "./form-types";

// Sending the booking request (F-14 AC-017, AC-024, AC-027, AC-029, AC-031,
// AC-034, AC-035; screens 05 to 10): one send at a time through
// `POST /api/book`. An answer `core` refused (400, `{error, path}`) puts its
// message beside the field and focuses the first such field; the values stay.
// The texts replaced since the form opened (409 `text_changed`) show a banner,
// reload the texts and clear the boxes (F-15 AC-004). A taken slot (409), a
// failed write (503, a network error) and the rate limit (429) each have their
// own message above the button. A stored request (200) is the receipt.

// A browser form reaches its route through an address constant, as the other
// forms do (`useAdminSave`).
const SEND_URL = "/api/book";

/** The hidden field a person never fills; the same name as the server's `HONEYPOT_FIELD`. */
export const HONEYPOT_FIELD = "website";

/** The codes of `core` that the route can answer with 400, each with a message. */
export const FORM_ERROR_CODES = [
  "invalid_input",
  "required",
  "too_long",
  "invalid_email",
  "invalid_phone",
  "invalid_language",
  "invalid_count",
  "invalid_time",
  "invalid_date",
  "time_in_past",
  "too_large",
  "date_choice_required",
  "date_choice_conflict",
  "age_not_confirmed",
  "unknown_field",
  "rules_not_accepted",
  "release_choice_required",
  "partner_name_required",
  "partner_name_not_allowed",
  "invalid_text",
  "consent_required",
  "duplicate_email",
  "referral_code_invalid",
  "service_inactive",
  "holiday_slot_required",
  "holiday_slot_not_allowed",
  "preferred_times_required",
  "preferred_times_not_allowed",
  "not_found",
  "holiday_date_not_published",
  "slot_started",
  "slot_not_free",
] as const;

export type SendStatus =
  | "idle"
  | "sending"
  | "sent"
  | "refused"
  | "slot_taken"
  | "texts_changed"
  | "failed"
  | "rate_limited";

const SIMPLE_KEYS = [
  "serviceId",
  "location",
  "concerns",
  "notes",
  "referralCode",
  "rulesAccepted",
];

/** The form's field key for a refused path, or `undefined` when no field has it. */
export function keyOfPath(
  path: unknown,
  state: BookingFormState,
  holiday: boolean,
): string | undefined {
  if (!Array.isArray(path) || path.length === 0) return undefined;
  const [head, second, third] = path as unknown[];
  if (
    head === "holidaySlot" ||
    head === "startTime" ||
    head === "date" ||
    (holiday && (head === "preferredChoices" || head === "preferredTimes"))
  ) {
    return "holidaySlot";
  }
  if (head === "preferredChoices" || head === "preferredTimes") {
    if (typeof second === "number" && second < state.choices.length) {
      return `preferredChoices.${second}.${third === "band" ? "band" : "date"}`;
    }
    return "preferredChoices";
  }
  if (head === "pets") {
    if (
      typeof second === "number" &&
      second < state.pets.length &&
      (third === "name" || third === "breed" || third === "age")
    ) {
      return `pets.${second}.${third}`;
    }
    return "pets";
  }
  if (head === "adultConfirmed") return "signature.consent";
  if (head === "release") {
    if (second === "choice") return "release.choice";
    return second === "partnerSharing"
      ? "release.partnerSharing.partnerName"
      : undefined;
  }
  if (head === "signature") {
    return second === "fullName" || second === "consent"
      ? `signature.${second}`
      : undefined;
  }
  if (head === "childrenFirstNames") {
    return typeof second === "number" && second < state.children.length
      ? `childrenFirstNames.${second}`
      : "childrenFirstNames";
  }
  if (head === "otherAdults") {
    return typeof second === "number" &&
      second < state.adults.length &&
      (third === "name" || third === "email")
      ? `otherAdults.${second}.${third}`
      : undefined;
  }
  if (head === "client") {
    return second === "name" || second === "email" || second === "phone"
      ? `client.${second}`
      : undefined;
  }
  return typeof head === "string" && SIMPLE_KEYS.includes(head)
    ? head
    : undefined;
}

/** The name of the input to focus for a field key. */
export function inputNameOf(
  key: string,
  state: BookingFormState,
): string | undefined {
  const parts = key.split(".");
  const [head, index, last] = parts;
  const choice = state.choices[Number(index)] ?? state.choices[0];
  if (head === "serviceId") return "service";
  if (head === "holidaySlot") return "slot";
  if (key === "release.choice") return "releaseChoice";
  if (key === "release.partnerSharing.partnerName") return "partnerName";
  if (key === "signature.fullName") return "signatureName";
  if (key === "signature.consent") return "signatureConsent";
  if (head === "childrenFirstNames") {
    const child = state.children[Number(index)] ?? state.children[0];
    return child === undefined ? undefined : `child${child.id}`;
  }
  if (head === "otherAdults") {
    const adult = state.adults[Number(index)];
    return adult === undefined
      ? undefined
      : `adult${last === "email" ? "Email" : "Name"}${adult.id}`;
  }
  if (head === "client") return index;
  if (head === "preferredChoices") {
    if (choice === undefined) return undefined;
    return last === "band"
      ? `choiceBand${choice.id}`
      : `choiceDate${choice.id}`;
  }
  if (head === "pets") {
    const pet = state.pets[Number(index)] ?? state.pets[0];
    return pet === undefined ? undefined : `pet${pet.id}${last ?? "name"}`;
  }
  return key;
}

/** The kind of field a key is, for the field's own wording of a code. */
function kindOf(key: string): string {
  const parts = key.split(".");
  const last = parts.at(-1) ?? key;
  if (parts[0] === "childrenFirstNames") return "childName";
  if (parts[0] === "otherAdults") {
    return last === "email" ? "adultEmail" : "adultName";
  }
  if (parts[0] === "pets" && parts.length === 3) {
    return last === "name"
      ? "petName"
      : last === "breed"
        ? "petBreed"
        : "petAge";
  }
  return last;
}

/** The body of the request: the form's state in the shape the route reads. */
export function buildRequestBody(
  state: BookingFormState,
  language: string,
  service: FormService | undefined,
  slots: readonly FormSlot[],
  honeypot: string,
  texts: FormTexts | null,
): Record<string, unknown> {
  const slot =
    service?.kind === "holiday"
      ? slots.find((s) => slotKey(s) === state.slotKey)
      : undefined;
  return {
    serviceId: state.serviceId,
    ...(service?.kind === "holiday"
      ? slot !== undefined && {
          holidaySlot: {
            holidayDateId: slot.holidayDateId,
            startTime: slot.startTime,
          },
        }
      : {
          preferredChoices: state.choices.map(({ date, band }) => ({
            date,
            band,
          })),
        }),
    client: { name: state.name, email: state.email, phone: state.phone },
    location: state.location,
    pets: state.pets.map(({ name, breed, age }) => ({ name, breed, age })),
    concerns: state.concerns,
    notes: state.notes,
    referralCode: state.referralCode,
    // One box confirms the age, the rules read and the signature (F-15 AC-009).
    adultConfirmed: state.signatureConsent,
    // The versions the client was shown (F-15 AC-004); a choice not made is
    // left out, and the route refuses the request with its field's code.
    rulesAccepted: state.rulesAccepted,
    ...(texts !== null && { rulesTextVersion: texts.rules.version }),
    ...(texts !== null &&
      state.releaseChoice !== "" && {
        release: {
          choice: state.releaseChoice,
          partnerSharing: state.partnerShare
            ? { share: true, partnerName: state.partnerName }
            : { share: false },
          releaseTextVersion: texts.release.version,
        },
      }),
    signature: {
      fullName: state.signatureName,
      consent: state.signatureConsent,
    },
    childrenFirstNames: state.childPresent
      ? state.children.map(({ name }) => name)
      : [],
    otherAdults: state.adults.map(({ name, email }) => ({ name, email })),
    language,
    [HONEYPOT_FIELD]: honeypot,
  };
}

export function useSendRequest({
  state,
  language,
  service,
  slots,
  texts,
  form,
  onSlotTaken,
  onTextsChanged,
}: {
  state: BookingFormState;
  language: string;
  service: FormService | undefined;
  slots: readonly FormSlot[];
  texts: FormTexts | null;
  form: RefObject<HTMLFormElement | null>;
  /** The chosen slot is gone: the form clears its choice. */
  onSlotTaken: () => void;
  /** The shown texts are no longer published: the form clears its boxes. */
  onTextsChanged: () => void;
}) {
  const t = useTranslations("Booking");
  const router = useRouter();
  const [status, setStatus] = useState<SendStatus>("idle");
  const [errors, setErrors] = useState<FieldErrors>({});
  // A new object on every refusal, so a field refused twice gets focus again.
  const [focus, setFocus] = useState<{ name: string } | null>(null);
  // One send at a time, also between two clicks before the button re-renders.
  const busy = useRef(false);

  // A layout effect, so the focus lands in the same commit as the messages.
  useLayoutEffect(() => {
    if (focus === null) return;
    form.current?.querySelector<HTMLElement>(`[name="${focus.name}"]`)?.focus();
  }, [focus, form]);

  function message(key: string, code: string): string {
    const kind = kindOf(key);
    for (const id of [
      `errors.field.${kind}.${code}`,
      `errors.field.${kind}.any`,
      `errors.generic.${code}`,
    ]) {
      if (t.has(id)) return t(id);
    }
    return t("errors.generic.invalid_input");
  }

  async function send(): Promise<void> {
    if (busy.current) return;
    busy.current = true;
    setStatus("sending");
    setErrors({});
    const honeypot = form.current?.querySelector<HTMLInputElement>(
      `[name="${HONEYPOT_FIELD}"]`,
    );
    const holiday = service?.kind === "holiday";
    try {
      const response = await fetch(SEND_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          buildRequestBody(
            state,
            language,
            service,
            slots,
            honeypot?.value ?? "",
            texts,
          ),
        ),
      }).catch(() => null);
      const answer: unknown = await response?.json().catch(() => null);
      const body =
        typeof answer === "object" && answer !== null
          ? (answer as { error?: unknown; path?: unknown })
          : {};
      if (response === null) setStatus("failed");
      else if (response.ok) setStatus("sent");
      else if (response.status === 429) setStatus("rate_limited");
      else if (response.status === 409 && body.error === "slot_taken") {
        setStatus("slot_taken");
        setErrors({ holidaySlot: t("slotTaken") });
        onSlotTaken();
        router.refresh();
        setFocus({ name: "slot" });
      } else if (response.status === 409 && body.error === "text_changed") {
        // The refreshed page passes the published texts down; the next send names them.
        setStatus("texts_changed");
        onTextsChanged();
        router.refresh();
      } else if (response.status === 400 && typeof body.error === "string") {
        const key = keyOfPath(body.path, state, holiday);
        const name = key === undefined ? undefined : inputNameOf(key, state);
        // A path no control carries is told in the summary alone.
        setStatus("refused");
        if (key !== undefined && name !== undefined) {
          setErrors({ [key]: message(key, body.error) });
          setFocus({ name });
        }
      } else setStatus("failed");
    } finally {
      busy.current = false;
    }
  }

  return { status, errors, send };
}
