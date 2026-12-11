#!/usr/bin/env bash
# Task-level check: type check, lint, format check, tests and build of the whole workspace.
# Runs the same from any directory, stops at the first failed step and names it.
# On success the last line states the test totals.
set -uo pipefail

source_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$source_dir" || exit 1

fail() {
  echo "FAIL — $1" >&2
  exit 1
}

if [[ ! -d node_modules ]]; then
  fail "dependencies are not installed: run \`npm ci\` in source/"
fi

# `packages` builds `core` and `server` to `dist` first: the type check reads them through
# their `exports`, and a stale or missing `dist` must fail here (architecture.md decision 42).
steps=(packages typecheck lint format test build)

script_for() {
  case "$1" in
    packages) echo "build:packages" ;;
    format) echo "format:check" ;;
    *) echo "$1" ;;
  esac
}

# Exit 0 when the npm script is set, 1 when it is missing or empty, 2 when package.json cannot be read.
has_script() {
  node -e '
    let scripts;
    try { scripts = JSON.parse(require("fs").readFileSync("package.json", "utf8")).scripts ?? {}; }
    catch { process.exit(2); }
    const s = scripts[process.argv[1]];
    process.exit(typeof s === "string" && s.trim() !== "" ? 0 : 1);
  ' "$1"
}

for step in "${steps[@]}"; do
  script="$(script_for "$step")"
  has_script "$script"
  case $? in
    0) ;;
    1) fail "step $step is not configured: npm script \"$script\" is missing from source/package.json" ;;
    *) fail "source/package.json cannot be read" ;;
  esac
done

test_log="$(mktemp)"
trap 'rm -f "$test_log"' EXIT

for step in "${steps[@]}"; do
  script="$(script_for "$step")"
  echo "==> $step"
  if [[ "$step" == "test" ]]; then
    npm run "$script" 2>&1 | tee "$test_log"
  else
    npm run "$script"
  fi
  status=$?
  if [[ $status -ne 0 ]]; then
    fail "step $step failed (exit $status)"
  fi
done

totals="$(sed -E 's/\x1b\[[0-9;]*m//g' "$test_log")"
files="$(echo "$totals" | sed -nE 's/^ *Test Files +([0-9]+) passed.*/\1/p' | tail -n 1)"
tests="$(echo "$totals" | sed -nE 's/^ *Tests +([0-9]+) passed.*/\1/p' | tail -n 1)"
if [[ -z "$files" || -z "$tests" ]]; then
  fail "step test passed but its totals could not be read"
fi

echo "PASS — tests: $files files, $tests passed"
