#!/usr/bin/env bash
# Task-level check: type check, lint, format check, tests and build of the whole workspace.
# Run from anywhere; exits non-zero on the first failure.
set -euo pipefail

cd "$(dirname "$0")/.."

echo "==> typecheck"; npm run typecheck
echo "==> lint"; npm run lint
echo "==> format"; npm run format:check
echo "==> test"; npm test
echo "==> build"; npm run build
