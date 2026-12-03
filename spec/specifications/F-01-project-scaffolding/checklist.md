# Manual Checklist — Project scaffolding (F-01)

Device criteria from `stories.md`. Fill in each **Result** line with `PASS` or `FAIL` (and a note on failure).

Automated run before this checklist (2026-12-03, `main` at `ac964f4`): `source/scripts/task-check.sh` exit 0, `PASS — tests: 9 files, 136 passed`.

---

## AC-005 — Fresh clone installs and passes the check

1. In a new empty folder, clone the repository and check out `main`.
2. Run `node --version`; confirm it is 22.x or later.
3. Run `cd source && npm ci`.
4. Run `scripts/task-check.sh` from `source/` (or `source/scripts/task-check.sh` from the repository root).

**Expected:** `npm ci` finishes with no errors (warnings allowed); `task-check.sh` prints the five step headings (type check, lint, format check, tests, build), exits 0, and its last line reads `PASS — tests: <n> files, <n> passed`.

**Result:** PASS — fresh clone, `npm ci`, `task-check.sh` exit 0, `PASS — tests: 9 files, 136 passed` (run by Claude, 2026-12-03)

---

## AC-019 — Web app runs locally

1. In `source/` (dependencies installed), run `npm run dev -w @wcs/web`.
2. Wait for the `Ready` line in the terminal.
3. Open `http://localhost:3000` in a browser.
4. Stop the server with Ctrl+C.

**Expected:** the page loads with no error overlay, shows the heading "Wild Canine Studios" and a line saying the site is coming soon.

**Result:** PASS — confirmed by the user: dev server up, placeholder page shown (2026-12-03)

---

## AC-027 — TypeScript rules file

1. Open `.claude/rules/typescript.md`.
2. Confirm it covers each of these:
   - the strict settings are never relaxed;
   - no `any`, `@ts-ignore` or non-null assertion without a stated reason;
   - the module boundaries and where each kind of code goes;
   - money as integer cents computed in `core`;
   - time and randomness passed into `core`, never read there;
   - file and naming conventions;
   - where tests live.

**Expected:** all seven points are present and agree with `spec/documents/architecture.md` §1.

**Result:** PASS — all seven points present; accepted by the user when closing the feature (2026-12-03)

---

## AC-028 — Setup in CLAUDE.md and README.md

1. Open `CLAUDE.md`, section **Setup**: confirm it names Node.js 22, the install command `(cd source && npm ci)`, `source/scripts/task-check.sh`, and the command to run `web` locally (`npm run dev -w @wcs/web`).
2. In `CLAUDE.md`, section **Rules**: confirm `.claude/rules/typescript.md` is listed.
3. Open `README.md`, section **Getting started**: confirm the same Node version and the same three commands.

**Expected:** both files give the same setup; the commands work as written (steps of AC-005 and AC-019).

**Result:** PASS — Setup, Rules and Getting started match; accepted by the user when closing the feature (2026-12-03)

---

## AC-029 — Test locations and toolchain recorded

1. Open `.claude/rules/qa.md`, section **Where tests live**: confirm the Unit, Integration and UI rows are filled in (no `_to be set_` placeholders).
2. Open `spec/documents/architecture.md` §1: confirm the test locations match `qa.md`.
3. In `architecture.md` §5: confirm Node.js 22 LTS is recorded as the minimum, and that typescript-eslint, Prettier, Vitest, React Testing Library and their plugins (jsdom, `@vitejs/plugin-react`, `eslint-config-next`, `eslint-plugin-import-x`) are recorded.

**Expected:** all locations filled and consistent; every development tool in `source/package.json` and the workspace `package.json` files appears in §5.

**Result:** PASS — no placeholders left in qa.md; §1 and §5 consistent; accepted by the user when closing the feature (2026-12-03)
