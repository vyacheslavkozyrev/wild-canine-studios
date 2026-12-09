# Progress — Referral program (F-13)

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Optional |      |       |
| Specify  | ✅ Complete | 2026-12-08 | Approved by the user: 23 criteria (22 auto, 1 device); decisions D1–D6 |
| UX       | ✅ Complete | 2026-12-08 | Approved by the user: 9 screens; usability review (no findings) and visual review (1 major + 4 minor fixed) |
| Plan     | ✅ Complete | 2026-12-08 | Approved by the user; 12 tasks |
| Build    | ✅ Complete | 2026-12-08 | 12 of 12 tasks committed |
| Verify   | ✅ Complete | 2026-12-08 | 22 automated criteria pass (4936 tests); AC-023 manual check completed by the user; label-key bug found in it fixed (17db655) |

Status values: ⏳ Pending · 🔄 In Progress · ✅ Complete · ➖ Optional / not needed · ⛔ Blocked

---

## Current Task

_None. While a task is in flight, this holds its ID and the step reached: `implemented`, `reviewed` or `tested`. Cleared in the commit that completes the task._

---

## Task Log

| Task | Summary | Review | Tests |
| ---- | ------- | ------ | ----- |
| T001 | Record the F-13 decisions in architecture.md (§3, decision 35) | no findings | 159 files, 4676 passed |
| T002 | Referral documents and input schemas; `validateDiscountRate` (445 lines, over the 400 guard; committed as is at the user's request) | 1 suggestion fixed | 161 files, 4727 passed |
| T003 | Referral summaries (earned, paid, owed), referred-booking lines, rate-in-terms test | 1 suggestion fixed | 163 files, 4744 passed |
| T004 | Referrer, share and payout repositories and the referred-booking port (memory and Cosmos) (549 lines, over the 400 guard; kept as one task at the user's request) | no findings, 1 suggestion deferred | 163 files, 4780 passed |
| T005 | Change functions: saveReferrer, recordPayout, saveDiscountRate (451 lines; oversized approved for F-13) | no findings | 164 files, 4806 passed |
| T006 | Read functions: admin referral readers and public checkReferralCode | 1 warning fixed | 165 files, 4817 passed |
| T007 | Admin referral routes: add, edit, payout, rate | no findings | 166 files, 4849 passed |
| T008 | Referrals list page: names, codes, shares, totals, empty and unavailable states | no findings, 1 suggestion deferred | 167 files, 4857 passed |
| T009 | Discount-rate form on the Referrals page | no findings | 168 files, 4871 passed |
| T010 | Add a referrer page and form | 1 suggestion fixed, 1 deferred (one error shown at a time, as in F-11 and F-12) | 169 files, 4894 passed |
| T011 | Referrer page: totals, edit form, referred bookings, shares and payouts lists (ReferredBooking gains request date and service name) | 2 warnings fixed | 170 files, 4915 passed |
| T012 | Record a payout form; payout minimum 1 cent; per-form unsaved-changes tracking | 2 warnings fixed | 171 files, 4936 passed |

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._

- T004 `source/packages/server/src/repositories/memory.ts:147` and `cosmos/documents.ts:287`: `newestFirst` is defined twice; one shared helper would remove it. Not blocking, no behaviour change.
- T008 `source/apps/web/site/content.ts:138`: the `invalid_amount` to `unavailable` mapping in `storedReferrers` has no test; the in-memory reader cannot produce that error, so it needs a fake reader. Not blocking.
- T010 `source/apps/web/components/admin/referrals/referrer-form.tsx` (screen 05): the form marks one wrong field per save, where screen 05 draws three. The shared `useAdminSave` hook and the admin route return the first refusal only, as in F-08, F-11 and F-12; AC-013 (first wrong field gets the message and focus) is met. Showing all would need `core` to collect every error; not done.

---

## Test Results

_Criteria coverage matrix and manual checklist outcome._

Run 2026-12-08: `source/scripts/task-check.sh` PASS, 171 files, 4936 tests passed.

| Criterion | Covering tests |
| --- | --- |
| AC-001 | referral-documents.test.ts |
| AC-002 | repositories-memory.test.ts, repositories-cosmos.test.ts (emulator only) |
| AC-003, AC-004 | referral-changes.test.ts |
| AC-005 | discount-rate.test.ts, referral-changes.test.ts |
| AC-006 | referral-read.test.ts |
| AC-007 | api-admin-referrals.test.ts |
| AC-008 | admin-referrals-list.test.tsx |
| AC-009, AC-010 | referral-summary.test.ts, referral-read.test.ts, admin-referrer-page.test.tsx |
| AC-011 | referral-read.test.ts, admin-referrals-list.test.tsx, admin-referrer-page.test.tsx |
| AC-012 | admin-referrer-form.test.tsx, admin-referrer-page.test.tsx |
| AC-013, AC-015 | admin-referrer-form.test.tsx |
| AC-014 | admin-referrer-page.test.tsx |
| AC-016 | admin-unsaved, admin-payout-form, admin-discount-rate-form, admin-referrer-form tests |
| AC-017, AC-019 | admin-payout-form.test.tsx |
| AC-018 | catalog-admin.test.ts, admin-payout-form.test.tsx, api-admin-referrals.test.ts |
| AC-020, AC-021 | admin-discount-rate-form.test.tsx |
| AC-022 | booking-terms-rate.test.ts |
| AC-023 [device] | checklist.md, passed (reported by the user, 2026-12-08) |

No gaps. Verify awaits the manual checklist.

---

## Amendments

```
### Amendment — YYYY-MM-DD
**Changed**: [documents updated]
**Reason**: [why]
**Impact**: [tasks or phases that must re-run]
```
