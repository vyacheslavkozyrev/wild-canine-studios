# Implementation Plan — Domain model (F-04)

Each task is **one implement → review → test → commit cycle** and produces exactly one commit. Rules for tasks:

- **Small:** about 50–200 changed lines, one clear purpose.
- **Green:** the repository builds and all tests pass after the task.
- **Tests travel with the code:** in the same task.
- **Ordered:** a task never depends on a later task.
- **Traceable:** each task names the acceptance criteria it covers.

All code is in `source/packages/core/`; paths below are relative to it. Every task exports its public names from `src/index.ts`.

## Tasks

- [x] T001 [Docs] Record the F-04 decisions before code depends on them: Zod in §5; the new settings (deposit wait, reopen days), payment kind `restoring`, photographer rescheduling, rounding and the Chicago time zone in §3 and §6; restoring paid online in `idea.md` decision 15 — `spec/documents/architecture.md`, `spec/documents/idea.md` — covers AC-047
- [x] T002 [Core] Foundations: the result type and error codes (an error carries a code and a field path, never a value), money helpers (percent of cents rounded half up, whole-cents checks), Chicago calendar helpers (calendar date of an instant, end of day N days later, across daylight saving); add `zod` as a dependency of `@wcs/core` — `package.json`, `src/result.ts`, `src/money.ts`, `src/calendar.ts` — tests `test/money.test.ts`, `test/calendar.test.ts` — covers AC-009, AC-027 (helpers)
- [ ] T003 [Core] Entity types for every §3 entity, with the status and kind unions — `src/entities.ts` — tests `test/entities.test.ts` (type-level checks) — covers AC-001, AC-002
- [ ] T004 [Core] Price settings and services: defaults, settings and service schemas, the launch services, the "price after discount ≥ deposit" rule, which services can be requested — `src/pricing.ts`, `src/services.ts` — tests `test/pricing.test.ts`, `test/services.test.ts` — covers AC-003, AC-004, AC-005, AC-006, AC-007
- [ ] T005 [Core] Order totals and extras — `src/order-total.ts` — tests `test/order-total.test.ts` — covers AC-008, AC-009, AC-010, AC-011, AC-012
- [ ] T006 [Core] Referral codes, shares and payouts — `src/referral.ts` — tests `test/referral.test.ts` — covers AC-013, AC-014, AC-015, AC-016
- [ ] T007 [Core] Holiday dates and slots — `src/holiday.ts` — tests `test/holiday.test.ts` — covers AC-017, AC-018, AC-019
- [ ] T008 [Core] Releases, required signers, release status and changes of choice — `src/release.ts` — tests `test/release.test.ts` — covers AC-033, AC-034, AC-035, AC-036
- [ ] T009 [Core] Booking state machine: the transition table with actors, rejection of every other state and event pair — `src/booking-state.ts` — tests `test/booking-state.test.ts` — covers AC-020, AC-021
- [ ] T010 [Core] Booking transition guards and effects: approve (client release, agreed time, deposit deadline), expire, slot and refund and referral effects, a late deposit — `src/booking-transitions.ts` — tests `test/booking-transitions.test.ts` — covers AC-022, AC-023, AC-024, AC-025
- [ ] T011 [Core] Rescheduling and delivery due dates — `src/reschedule.ts`, `src/delivery.ts` — tests `test/reschedule.test.ts`, `test/delivery.test.ts` — covers AC-026, AC-031, AC-032
- [ ] T012 [Core] Gallery window, restoring and retention — `src/gallery.ts` — tests `test/gallery.test.ts` — covers AC-027, AC-028, AC-029, AC-030
- [ ] T013 [Core] Review states, removal reasons and the referral disclosure — `src/review.ts` — tests `test/review.test.ts` — covers AC-037, AC-038, AC-039
- [ ] T014 [Core] Request schemas, part 1: booking request and signature — `src/schemas/booking-request.ts`, `src/schemas/signature.ts` — tests `test/schemas/booking-request.test.ts`, `test/schemas/signature.test.ts` — covers AC-040, AC-041, AC-045 (these shapes)
- [ ] T015 [Core] Request schemas, part 2: approval and decline, photo selection, review submission; errors without values for every schema — `src/schemas/approval.ts`, `src/schemas/selection.ts`, `src/schemas/review-submission.ts`, `src/schemas/errors.ts` — tests `test/schemas/approval.test.ts`, `test/schemas/selection.test.ts`, `test/schemas/review-submission.test.ts`, `test/schemas/errors.test.ts` — covers AC-042, AC-043, AC-044, AC-045
- [ ] T016 [Core] Service area as data — `src/service-area.ts` — tests `test/service-area.test.ts` — covers AC-046

## Rationale

- **Decisions first (T001).** Zod must be in `architecture.md` §5 before `core` depends on it, and the new settings and payment kind change §3.
- **Foundations (T002) before rules.** Every rule returns the same result type, rounds money the same way and computes Chicago calendar dates the same way, so these come first, with their own tests (including a daylight-saving case).
- **Types (T003), then rules from the simplest to the most connected.** Prices and services (T004) feed totals (T005) and referral shares (T006); holiday slots (T007) and releases (T008) feed the booking state machine (T009, T010); rescheduling and due dates (T011) and the gallery window (T012) build on the states; reviews (T013) stand alone.
- **State machine split in two (T009, T010)** to stay under the size guard: the table and its exhaustive rejection test, then the guards and effects of individual changes.
- **Schemas last (T014, T015)**, once the types and rules they check exist; split by shape to stay under the size guard. AC-045 (no value in any error) is tested for every schema in T015.
- **Purity.** Everything is in `core`: no clock, randomness, I/O or environment; the lint rules from F-01 enforce it. Time is passed in as an argument; the Chicago time zone uses the ECMAScript `Intl` API, which is part of the language, not a Node.js module.
- **Size guard.** `source/package-lock.json` is left out of the 400-line count, as in F-01.
- **No unmet prerequisites.** F-01 is complete.

## Layer Tags

| Tag | Scope |
|-----|-------|
| `[Build]` | Project setup, manifests, scripts |
| `[Docs]` | Documentation changes required by the feature |

Add layer tags matching the modules in `architecture.md` §1.
