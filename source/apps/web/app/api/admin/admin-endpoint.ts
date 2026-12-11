import {
  emailMessage,
  err,
  isPolicyVersionLabel,
  parseDollars,
  parseWith,
  serviceSchema,
  type DomainError,
  type PolicyDraftInput,
  type PolicyId,
  type Result,
} from "@wcs/core";
import {
  createAdminContentReader,
  createContentChanges,
  createContentReader,
  createEmailAdmin,
  createEmailService,
  createEmailTemplateChanges,
  createEmailTemplateReader,
  createHolidayChanges,
  createPortfolioFilterChanges,
  createPortfolioChanges,
  createReferralChanges,
  type NewPhotoFields,
  type NewServiceInput,
  type ReadError,
} from "@wcs/server";
import { withAdminRoute } from "../../../auth/guard";
import {
  contentRepositories,
  portfolioImageStoreInUse,
} from "../../../site/content";
import { revalidateContent } from "../../../site/revalidate";
import { isPolicyId } from "../public-endpoint";

// What the admin routes share (F-08 AC-042, AC-043): the read and change
// functions, the reading of a JSON body and the answers. A route checks the
// body's shape only; every rule is `core`'s, through the change function.

/** The largest body an admin route reads (AC-043). */
export const MAX_BODY_BYTES = 256 * 1024;

/** A JSON answer of an admin route, never cached. */
export function adminJson(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

/** The read and change functions over the site's repositories, with the
 * admin reader that also returns drafts (F-08 AC-040); the changes revalidate
 * the public pages they touch (F-07 AC-013). */
export function adminContent() {
  const repositories = contentRepositories();
  return {
    reader: createContentReader(repositories),
    adminReader: createAdminContentReader(repositories),
    changes: createContentChanges(repositories, revalidateContent),
  };
}

/** The current time, as a change function stores it. */
export function currentTime(): string {
  return new Date().toISOString();
}

type Outcome =
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: false; readonly error: ReadError | DomainError };

/** The codes of a rule that refuses a change to the stored versions (AC-043). */
const CONFLICTS: readonly string[] = [
  "draft_exists",
  "not_a_draft",
  "version_not_greater",
  "filter_in_use",
  "last_filter",
];

/**
 * The answer to a read or a change: 200 with the document; 404 for
 * `not_found`; 409 with the rule's code for a conflict with what is stored;
 * 503 with the code alone for `unavailable` and
 * `invalid_document`, logged by document type and code; 400 with `core`'s
 * code and field path for refused input, never the value (AC-043).
 */
export function adminResult(outcome: Outcome): Response {
  if (outcome.ok) return adminJson(outcome.value);
  const { error } = outcome;
  if (error.code === "not_found") return adminJson({ error: "not_found" }, 404);
  if ("documentType" in error) {
    console.error(`admin content error: ${error.documentType} ${error.code}`);
    return adminJson({ error: error.code }, 503);
  }
  const path = error.path === undefined ? {} : { path: error.path };
  const status = CONFLICTS.includes(error.code) ? 409 : 400;
  return adminJson({ error: error.code, ...path }, status);
}

export type JsonBody =
  | { readonly ok: true; readonly value: Readonly<Record<string, unknown>> }
  | { readonly ok: false; readonly response: Response };

const tooLarge = (): JsonBody => ({
  ok: false,
  response: adminJson({ error: "too_large" }, 413),
});

/** The body as text, or `null` once it passes `MAX_BODY_BYTES`. */
async function limitedText(request: Request): Promise<string | null> {
  if (request.body === null) return "";
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

/**
 * The request's JSON object: 413 `too_large` past 256 KB, 400 `invalid_json`
 * for a body that is not JSON, 400 `invalid_input` for JSON that is not an
 * object (AC-043). Nothing is read past the limit.
 */
export async function readJsonBody(request: Request): Promise<JsonBody> {
  const length = Number(request.headers.get("content-length"));
  if (length > MAX_BODY_BYTES) return tooLarge();
  const text = await limitedText(request);
  if (text === null) return tooLarge();
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { ok: false, response: adminJson({ error: "invalid_json" }, 400) };
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { ok: false, response: adminJson({ error: "invalid_input" }, 400) };
  }
  return { ok: true, value: value as Record<string, unknown> };
}

/** The answer to a method the route does not serve, after the guard. */
export function adminMethodNotAllowed(allow: string) {
  return withAdminRoute<unknown>(
    async () => new Response(null, { status: 405, headers: { Allow: allow } }),
  );
}

/** The path segments of a policy route: `[id]` and, below it, `[version]`. */
export interface PolicyContext {
  readonly params: Promise<{ id: string; version?: string }>;
}

export type PolicyTarget =
  | { readonly ok: true; readonly policyId: PolicyId; readonly version: string }
  | { readonly ok: false; readonly response: Response };

/**
 * The policy and version a route names (`version` is empty on the versions
 * route, which has no `[version]` segment); an unknown policy, or a segment
 * that is not a version label, is a 404 without a read (AC-043).
 */
export async function policyTarget(
  context: PolicyContext,
): Promise<PolicyTarget> {
  const { id, version = "" } = await context.params;
  const known =
    isPolicyId(id) && (version === "" || isPolicyVersionLabel(version));
  if (!known) {
    return { ok: false, response: adminJson({ error: "not_found" }, 404) };
  }
  return { ok: true, policyId: id, version };
}

/**
 * A draft as the body gives it, picked by name: the policy comes from the
 * path, and `core` checks every field before the write (AC-042).
 */
export function policyDraftInput(
  policyId: PolicyId,
  version: unknown,
  body: Readonly<Record<string, unknown>>,
): PolicyDraftInput {
  // Only the shape is known here: `createDraft` and `editDraft` validate it.
  return {
    policyId,
    version,
    legalReview: body.legalReview,
    title: body.title,
    body: body.body,
  } as PolicyDraftInput;
}

/**
 * An amount the owner typed in dollars, as whole cents (F-11 D3); a value
 * that is not text is `invalid_amount`. The error's path is the document
 * field the amount is stored in, as `core`'s own checks of it give it.
 */
export function dollarsField(value: unknown, field: string): Result<number> {
  return parseDollars(typeof value === "string" ? value : "", [field]);
}

/** The fields of a service the service form sends (F-11 AC-008, AC-013). */
type ServiceFields = Omit<NewServiceInput, "priceCents">;

/** The fields the service form shows above the price, in its order. */
const fieldsBeforePrice = serviceSchema.pick({
  name: true,
  description: true,
  sessionMinutes: true,
  photoCount: true,
});

/**
 * A service as the body gives it, picked by name, with its price typed in
 * dollars (`price`) parsed into `priceCents`; a refused price answers 400
 * with the path `["priceCents"]` (F-11 AC-023), unless a field above it is
 * wrong too: the first wrong field in the form's order is refused (AC-009).
 */
export function serviceBody(
  body: Readonly<Record<string, unknown>>,
): Result<NewServiceInput> {
  // Only the shape is known here: the change function validates every field.
  const fields = {
    name: body.name,
    description: body.description,
    sessionMinutes: body.sessionMinutes,
    photoCount: body.photoCount,
    availability: body.availability,
    active: body.active,
  } as ServiceFields;
  const price = dollarsField(body.price, "priceCents");
  if (!price.ok) {
    const before = parseWith(fieldsBeforePrice, fields);
    return before.ok ? price : before;
  }
  return { ok: true, value: { ...fields, priceCents: price.value } };
}

/** The largest body of the add route, the photo included (F-10 AC-032). */
export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

/** The change functions that also move the photo files (F-10 AC-032); the
 * store is built on the first call, and one that cannot be is `unavailable`. */
export async function portfolioChanges() {
  try {
    return createPortfolioChanges(
      contentRepositories(),
      await portfolioImageStoreInUse(),
      revalidateContent,
    );
  } catch {
    return null;
  }
}

/** The answer when the photo store cannot be built (F-10 AC-032). */
export const portfolioUnavailable = (): Response =>
  adminJson({ error: "unavailable" }, 503);

export type FormBody =
  | { readonly ok: true; readonly value: FormData }
  | { readonly ok: false; readonly response: Response };

/**
 * The request's multipart form: 413 `too_large` past 15 MB, decided from the
 * declared length before anything is read and again while reading; 400
 * `invalid_input` for a body that is not a form (F-10 AC-032).
 */
export async function readFormBody(request: Request): Promise<FormBody> {
  const tooBig = (): FormBody => ({
    ok: false,
    response: adminJson({ error: "too_large" }, 413),
  });
  if (Number(request.headers.get("content-length")) > MAX_UPLOAD_BYTES) {
    return tooBig();
  }
  const type = request.headers.get("content-type") ?? "";
  if (!type.toLowerCase().startsWith("multipart/form-data") || !request.body) {
    return { ok: false, response: adminJson({ error: "invalid_input" }, 400) };
  }
  const reader = request.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_UPLOAD_BYTES) {
      await reader.cancel();
      return tooBig();
    }
    chunks.push(new Uint8Array(value));
  }
  try {
    const form = await new Response(new Blob(chunks), {
      headers: { "content-type": type },
    }).formData();
    return { ok: true, value: form };
  } catch {
    return { ok: false, response: adminJson({ error: "invalid_input" }, 400) };
  }
}

/** The fields of a photo as the form sends them, picked by name; `core`
 * checks every one in the change function. */
export function photoFields(body: Readonly<Record<string, unknown>>) {
  return {
    description: body.description,
    caption: body.caption,
    filters: body.filters,
    published: body.published,
    bestPhoto: body.bestPhoto,
  } as unknown as NewPhotoFields;
}

/** The change functions of the holiday dates (F-12 AC-026). */
export function holidayChanges() {
  return createHolidayChanges(contentRepositories(), revalidateContent);
}

/** The fields of a holiday date as the form sends them, picked by name; the
 * id comes from the path and `core` checks every field (F-12 AC-026). */
export function holidayFields(body: Readonly<Record<string, unknown>>) {
  return {
    date: body.date,
    deliveryDate: body.deliveryDate,
    published: body.published,
    windows: body.windows,
  };
}

/** The change functions of the portfolio filter list (F-31 AC-007 to
 * AC-010). */
export function portfolioFilterChanges() {
  return createPortfolioFilterChanges(contentRepositories(), revalidateContent);
}

/** The change functions of the referrers and their payouts (F-13 AC-007);
 * referral data is never cached, so nothing is revalidated. */
export function referralChanges() {
  return createReferralChanges(contentRepositories());
}

/** The fields of a referrer as the form sends them, picked by name; the id
 * comes from the path and `core` checks every field (F-13 AC-007). */
export function referrerFields(body: Readonly<Record<string, unknown>>) {
  return {
    name: body.name,
    contact: body.contact,
    code: body.code,
    sharePercent: body.sharePercent,
    active: body.active,
  };
}

/**
 * A payout as the form sends it: the amount typed in dollars (`amount`) is
 * parsed into `amountCents` (from $0.01 up), a refused amount answers 400 with the path
 * `["amountCents"]`; the date and note are checked by `core` (F-13 AC-007).
 */
export function payoutBody(body: Readonly<Record<string, unknown>>) {
  // Any positive amount is a payout (F-13 AC-018): the $1.00 minimum of F-11
  // prices does not apply, and zero is an `invalid_amount`.
  const typed = typeof body.amount === "string" ? body.amount : "";
  const parsed = parseDollars(typed, ["amountCents"], 1);
  const amount =
    !parsed.ok && parsed.error.code === "below_minimum"
      ? err("invalid_amount", ["amountCents"])
      : parsed;
  if (!amount.ok) return amount;
  return {
    ok: true as const,
    value: { date: body.date, amountCents: amount.value, note: body.note },
  };
}

/** The key of an email template as the path gives it, or `null` for a key
 * outside the catalog: the route answers 404 before any read, write or send
 * (F-09 AC-025). */
export function knownEmailKey(key: string): string | null {
  return emailMessage(key) === undefined ? null : key;
}

/** The answer for an email key outside the catalog (F-09 AC-025). */
export const emailNotFound = (): Response =>
  adminJson({ error: "not_found" }, 404);

/** The save function of the email templates (F-09 AC-021, AC-025); a save is
 * read at once by each send, so nothing is revalidated. */
export function emailChanges() {
  return createEmailTemplateChanges(contentRepositories());
}

/** The preview and test-send helpers over the stored templates and the
 * studio's settings (F-09 AC-023, AC-024). */
export function emailAdmin() {
  const repositories = contentRepositories();
  const allowLocalhost = process.env.NODE_ENV !== "production";
  const content = createContentReader(repositories);
  const service = createEmailService({
    templates: createEmailTemplateReader(repositories),
    content,
    allowLocalhost,
  });
  return createEmailAdmin({ content, service, allowLocalhost });
}

type EmailOutcome =
  | { readonly ok: true; readonly value: unknown }
  | {
      readonly ok: false;
      readonly error:
        | { readonly code: "not_found" }
        | { readonly code: "unavailable" | "invalid_document" | "conflict" }
        | {
            readonly code: "invalid_input";
            readonly errors: readonly unknown[];
          };
    };

/**
 * The answer to a save or a preview of an email template: 200 with the
 * document; 404 `not_found`; 400 `invalid_input` with each field's path and
 * code, never the text; 503 `unavailable` for a store that cannot be used
 * (F-09 AC-025).
 */
export function emailResult(outcome: EmailOutcome): Response {
  if (outcome.ok) return adminJson(outcome.value);
  const { error } = outcome;
  if (error.code === "not_found") return emailNotFound();
  if (error.code === "invalid_input") {
    return adminJson({ error: error.code, errors: error.errors }, 400);
  }
  console.error(`admin email error: ${error.code}`);
  return adminJson({ error: "unavailable" }, 503);
}

/** The answer to a resend or a recorded change of a release (F-15 AC-033,
 * AC-038): 404 `not_found`; 409 `link_closed`; 502 `send_failed` (the old link
 * is already dead, the admin resends); 503 `unavailable`; 400 with `core`'s
 * code and field path, never the value. */
export function releaseResult(
  outcome:
    | { readonly ok: true; readonly value: unknown }
    | {
        readonly ok: false;
        readonly error: { readonly code: string; readonly path?: unknown };
      },
): Response {
  if (outcome.ok) return adminJson(outcome.value);
  const { code, path } = outcome.error;
  if (code === "not_found") return adminJson({ error: code }, 404);
  if (code === "link_closed") return adminJson({ error: code }, 409);
  if (code === "send_failed") return adminJson({ error: code }, 502);
  if (code === "unavailable") return adminJson({ error: code }, 503);
  return adminJson(
    { error: code, ...(path === undefined ? {} : { path }) },
    400,
  );
}
