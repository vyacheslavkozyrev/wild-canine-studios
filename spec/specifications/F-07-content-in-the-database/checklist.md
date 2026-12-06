# Manual Checklist — Content in the database (F-07)

Device criteria from `stories.md`. Fill in each **Result** line with `PASS` or `FAIL` (and a note on failure).

Automated run before this checklist (2026-12-05, `main` at `27ed481`): `source/scripts/task-check.sh` exit 0, `PASS — tests: 96 files, 3083 passed`.

Before AC-010 and AC-027: Docker running; `source/apps/web/.env.local` copied from `source/apps/web/.env.example` and filled as the Setup section of `CLAUDE.md` says (`COSMOS_ENDPOINT=http://localhost:8081`, `COSMOS_DATABASE=wcs`, `COSMOS_KEY` = the emulator's well-known key). Run every command from the repository root.

---

## AC-010 — Contract suites pass against the Cosmos DB emulator

1. Start the emulator: `docker run --rm --detach --name cosmos-emulator --publish 8081:8081 --publish 1234:1234 mcr.microsoft.com/cosmosdb/linux/azure-cosmos-emulator:vnext-preview`. Wait until `docker logs cosmos-emulator` shows it is ready (about a minute).
2. Create the containers: `(cd source && npm run seed -w @wcs/server)`.
3. Run `(cd source && npm run test:cosmos -w @wcs/server)`.

**Expected:**

- Step 2: the script prints `localhost` as the host and created/kept counts per document type; no key and no content in the output.
- Step 3: Vitest runs the `server-cosmos` project (the contract suites of studio settings, page texts, policy versions, services, pricing settings and portfolio photos) and every test passes, none skipped.

**Result:** PASS (2026-12-05, local emulator): the seed created 25 documents and printed only `localhost` and counts; a second run created 0 and kept 25; `test:cosmos` passed 34 of 34.

---

## AC-027 — Local site reads the emulator; a changed phone shows on reload

1. With the emulator running and seeded (AC-010 steps 1–2), run `(cd source && npm run dev -w @wcs/web)`.
2. Open http://localhost:3000, then `/services`, `/about`, `/faq`, `/contact` and `/policies/release`.
3. Open the same pages in Spanish: http://localhost:3000/es, `/es/services`, `/es/about`, `/es/faq`, `/es/contact`, `/es/policies/release`.
4. Compare each page with the site before F-07: `git worktree add ../wcs-f06 ddde9fe` (the last F-06 commit), then in it `(cd source && npm ci && npm run dev -w @wcs/web -- --port 3001)` and open the same addresses on port 3001. Remove it afterwards with `git worktree remove ../wcs-f06`.
5. Open the emulator's data explorer at http://localhost:1234. In database `wcs`, container `content`, open the document with id `studioSettings`, set `phone` to `(847) 555-0123`, and save.
6. Keep the dev server running (`npm run dev`, step 1): no restart and no cache deletion. Reload `/contact` and `/es/contact` in the browser.

**Expected:**

- Steps 2–4: every page shows the same texts, services, prices, photos, studio details and policy text as before F-07, in both languages; the policy page shows `v0.1` and the "under legal review" banner; no error page.
- Step 6: on the reload, the contact page and the footer (on every page) show `(847) 555-0123` in both languages, in place of the empty-phone placeholder.

Note: in development nothing is cached (D8, AC-033). In production, a document edited directly in the database (not through a change function) shows within an hour, when the cached read expires.

**Result:** PASS (2026-12-05, confirmed by the user).

---

## AC-030 — Develop environment seeded and serving the content

Needs the first deployment of F-03 to the develop environment.

1. Follow `infra/README.md`, runbook step 8 **Seed the database**: grant your data role, run the seed with `COSMOS_AUTH=azure-cli` against the develop endpoint, and note the printed counts.
2. Open the live site's home page, `/contact` and `/policies/release`.
3. Remove your data role with the loop at the end of step 8.

**Expected:**

- Step 1: the seed prints the develop endpoint's host and created counts (1 studio settings, 6 page texts, 8 policies, the launch services, 1 pricing settings, 6 photos); no key or content printed. A second run creates nothing.
- Step 2: the pages show the seeded launch content (no error page); the policy page shows `v0.1` with the "under legal review" banner.
- Step 3: `az cosmosdb sql role assignment list` no longer lists your principal.

**Result:** DEFERRED by the user until the first deployment to the develop environment (Azure subscription expected 2026-12-08), together with F-03's device checks.
