#!/usr/bin/env bash
# Task-level check: build or type check, lint, format check and tests of the whole project.
# Run from anywhere; exits non-zero on the first failure.
# A check that is not configured yet is reported as a failure, never a pass.
set -euo pipefail

cd "$(dirname "$0")/.."

# Replace these with the commands of the chosen stack (F-01), for example:
#   echo "==> typecheck"; npm run typecheck
#   echo "==> lint";      npm run lint
#   echo "==> format";    npm run format:check
#   echo "==> test";      npm test

echo "task-check.sh is not configured yet: add the checks of the stack (F-01)." >&2
exit 1
