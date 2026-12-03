# Manual Checklist — Domain model (F-04)

Device criteria from `stories.md`. Fill in each **Result** line with `PASS` or `FAIL` (and a note on failure).

Automated run before this checklist (2026-12-03, `main` at `35315f4`): `source/scripts/task-check.sh` exit 0, `PASS — tests: 31 files, 1186 passed`.

---

## AC-047 — Decisions recorded in architecture.md and idea.md

1. Open `spec/documents/architecture.md`, section **5. Technology**. Find the **Validation** row.
2. In section **3. Domain model**, read the `PricingSettings`, `Session gallery` and `Payment` rows and the text under the state diagram.
3. In section **6. Decisions**, read decisions 14 to 19.
4. Open `spec/documents/idea.md` and read decision **15. Restoring a closed gallery**.

**Expected:**

- Step 1: the Validation row names `zod` in `core` for request shapes and settings.
- Step 2: `PricingSettings` lists deposit wait (48 hours) and reopen days (14); `Payment.kind` includes `restoring`; the gallery row gives `closesAt`, `reopenedUntil` and `deleteAfter` at the end of the day in Chicago; the text says an `awaiting_deposit` booking expires at its deadline, the photographer can reschedule (reason `client` once, at least 48 hours ahead; `weather` and `studio` always), and restoring needs a verified Stripe payment of kind `restoring`; calendar rules use America/Chicago.
- Step 3: decisions cover Zod (14), the 48-hour deposit wait (15), restoring paid online through Stripe with kind `restoring` and 14 reopen days (16), photographer rescheduling (17), rounding half up and the Chicago time zone (18), and pure `core` with error codes without values (19).
- Step 4: decision 15 says restoring is paid online through Stripe and reopens the gallery for 14 days, never past the deletion date.

**Result:** PASS (confirmed by the user, 2026-12-03)
