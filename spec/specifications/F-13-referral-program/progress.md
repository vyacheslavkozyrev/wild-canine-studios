# Progress — Referral program (F-13)

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Optional |      |       |
| Specify  | ✅ Complete | 2026-12-08 | Approved by the user: 23 criteria (22 auto, 1 device); decisions D1–D6 |
| UX       | ✅ Complete | 2026-12-08 | Approved by the user: 9 screens; usability review (no findings) and visual review (1 major + 4 minor fixed) |
| Plan     | ✅ Complete | 2026-12-08 | Approved by the user; 12 tasks |
| Build    | 🔄 In Progress | | 9 of 12 tasks committed |
| Verify   | ⏳ Pending  |      | Criteria coverage and the manual checklist |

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

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._

- T004 `source/packages/server/src/repositories/memory.ts:147` and `cosmos/documents.ts:287`: `newestFirst` is defined twice; one shared helper would remove it. Not blocking, no behaviour change.
- T008 `source/apps/web/site/content.ts:138`: the `invalid_amount` to `unavailable` mapping in `storedReferrers` has no test; the in-memory reader cannot produce that error, so it needs a fake reader. Not blocking.

---

## Test Results

_Criteria coverage matrix and manual checklist outcome._

---

## Amendments

```
### Amendment — YYYY-MM-DD
**Changed**: [documents updated]
**Reason**: [why]
**Impact**: [tasks or phases that must re-run]
```
