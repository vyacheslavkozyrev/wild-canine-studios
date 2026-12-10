# Manual Checklist — Azure infrastructure and deployment (F-03)

Covers the 3 `[device]` criteria of F-03 that remain after 2026-12-10: the documents (Part A). The nine that needed the real deployment moved to F-32 (`spec/specifications/F-32-production-deployment/checklist.md`); the budget criterion was dropped (the owner keeps the budgets, `architecture.md` decision 37). Each check says which runbook step it follows. In the commands, `<rg>` is the resource group, and `out <name>` stands for
`az deployment group show -g <rg> -n main --query properties.outputs.<name>.value -o tsv`.

Mark each **Result** line `PASS` or `FAIL` and add a note for any failure.

Checks that also settle an open deferred finding from `progress.md` are marked **Deferred finding:**.

---

## Part A — Documents (before any deployment)

### AC-001 — Cosmos DB recorded in `architecture.md` §4

1. Open `spec/documents/architecture.md`, section **4. External services**, row **Database**.
2. Check that the row names **Azure Cosmos DB for NoSQL with the free tier** as decided, with no "proposed" or "_verify_" marker.
3. Check that it gives the free amount (1000 RU/s and 25 GB), the limit of **one free-tier account per subscription**, and the included periodic backups (two free copies, 24-hour interval, 48-hour retention).
4. Check that each fact has a source link, and that the row says when the facts were checked (2026-12-03).

**Expected:** all four points are present.
**Result:** PASS (checked against `architecture.md` by Claude, 2026-12-10)

### AC-002 — Rates and cost estimate in §5 and decision 9

1. In `architecture.md`, open §6 decision 9 and §5 **Cost estimate**.
2. Check decision 9 gives the Container Apps rates: active vCPU, idle vCPU, memory, requests, and the monthly free grant (180,000 vCPU-seconds, 360,000 GiB-seconds, 2 million requests).
3. In the cost estimate, check the rows for: Functions on **Flex Consumption** with its free grant; **Container Registry Basic** with its included 10 GiB (the fallback taken in place of GitHub Container Registry); **Log Analytics** with its free 5 GB a month.
4. Check the **Total** row is under $50 (about $16–26) and states the assumed load.
5. Check each rate has a source link and the date checked (2026-12-03).

**Expected:** all rates, grants and the total are present, each with a source and date.
**Result:** PASS (checked against `architecture.md` by Claude, 2026-12-10)

### AC-003 — Decisions D1–D7 and the region in §6

1. In `architecture.md` §6, find decisions **20 to 26**.
2. Check they record F-03 D1 to D7 in order (Cosmos DB free tier; code with offline checks; staging by label; OIDC; apex with `www` redirect; one environment; logs within the free allowance).
3. Check decision **27** names the region **North Central US** with the reason (nearest to Buffalo Grove, services confirmed there) and the fallback Central US.

**Expected:** decisions 20–27 are present and match D1–D7 and the region.
**Result:** PASS (checked against `architecture.md` by Claude, 2026-12-10)

---
