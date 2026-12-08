#!/bin/bash
# Local verification: the same checks as CI (.github/workflows/ci.yml), in the same order.
#
#   1. openspec validate --all --strict   - OpenSpec specs and changes (CI job `specs`)
#   2. npm ci in scripts/                 - the checks' dependencies
#   3. self-tests of the checks           (scripts/test-checks.mjs)
#   4. rule check                         (TEST-2)
#   5. feature check                      (TEST-1)
#   6. manual checks list                 (TEST-8)
#   7. lock against $SUNSHINE_BASE        (TEST-5, CI job `lock`; default origin/main)
#   8. website: npm ci, lint, unit tests, build, cases and scenarios, report check (CI job `web`)
#
# SUNSHINE_BASE names the base branch a pull request would target (CI uses the pull request's
# base). SUNSHINE_RUNS repeats the website's cases and scenarios (the five runs of 9.6).
#
# Usage:
#   ./scripts/verify-local.sh          # all steps; run before every push
#   ./scripts/verify-local.sh --quick  # the fastest step only
#
# Requirements: the OpenSpec CLI in the version pinned in .github/workflows/ci.yml
# (`npm install -g @fission-ai/openspec@<that version>`), Node 22 and npm, and Chromium for
# Playwright (`npx playwright install chromium` in web/, where it is not provided).

set -u
PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PROJECT_DIR"

# The file that pins the OpenSpec version. CI runs that version, so this script refuses another.
PIN_FILE=".github/workflows/ci.yml"

if [ -t 1 ]; then
    RED=$'\033[0;31m' GREEN=$'\033[0;32m' YELLOW=$'\033[1;33m' NC=$'\033[0m'
else
    RED='' GREEN='' YELLOW='' NC=''
fi

# One shell command line per step, in CI's order. Put a step that contains $ or backticks in
# single quotes, so that it is expanded when the step runs and not when this script starts.
STEPS=(
    "openspec validate --all --strict --no-interactive"
    "npm ci --prefix scripts --no-audit --no-fund --silent"
    "node scripts/test-checks.mjs"
    "node scripts/check-rules.mjs"
    "node scripts/generate-features.mjs --check"
    "node scripts/generate-manual-checks.mjs --check"
    'node scripts/check-lock.mjs "${SUNSHINE_BASE:-origin/main}"'
    'cd web && npm ci --no-audit --no-fund --silent && npm run lint && npm run test:unit && npm run build && for i in $(seq 1 "${SUNSHINE_RUNS:-1}"); do echo "=== Run $i ==="; npm run test:e2e && node ../scripts/check-report.mjs web test-results/report.json || exit 1; done'
)
# The fastest check that exists: usually the formatter or the linter, else the tests. The version
# check below applies only to runs that include the OpenSpec step.
QUICK_STEPS=(
    "openspec validate --all --strict --no-interactive"
    "npm ci --prefix scripts --no-audit --no-fund --silent"
    "node scripts/test-checks.mjs"
    "node scripts/check-rules.mjs"
    "node scripts/generate-features.mjs --check"
    "node scripts/generate-manual-checks.mjs --check"
    'node scripts/check-lock.mjs "${SUNSHINE_BASE:-origin/main}"'
    'cd web && npm ci --no-audit --no-fund --silent && npm run lint && npm run test:unit && npm run build && for i in $(seq 1 "${SUNSHINE_RUNS:-1}"); do echo "=== Run $i ==="; npm run test:e2e && node ../scripts/check-report.mjs web test-results/report.json || exit 1; done'
)

case "${1:-}" in
    "") ;;
    --quick) STEPS=("${QUICK_STEPS[@]}") ;;
    --help | -h)
        # The comment block above, without the shebang line.
        awk 'NR > 1 && /^#/ { sub(/^# ?/, ""); print; next } NR > 1 { exit }' "$0"
        exit 0
        ;;
    *)
        echo "Unknown option: $1 (see --help)"
        exit 1
        ;;
esac

# Only where a step runs the OpenSpec CLI: it must be the version CI pins, so that both validate
# by the same rules.
if printf '%s\n' "${STEPS[@]}" | grep -q '^openspec '; then
    OPENSPEC_VERSION="$(grep -oE '@fission-ai/openspec@[0-9][0-9.]*' "$PIN_FILE" 2> /dev/null | head -n 1 | cut -d@ -f3)"
    if [ -z "$OPENSPEC_VERSION" ]; then
        echo "${RED}[FAIL]${NC} no pinned OpenSpec version found in $PIN_FILE"
        exit 1
    fi
    installed="$(openspec --version 2> /dev/null || true)"
    if [ "$installed" != "$OPENSPEC_VERSION" ]; then
        echo "${RED}[FAIL]${NC} openspec ${installed:-not found}, CI uses $OPENSPEC_VERSION:" \
            "npm install -g @fission-ai/openspec@$OPENSPEC_VERSION"
        exit 1
    fi
fi
export OPENSPEC_TELEMETRY=0

# Every step runs, so that one run shows all failures.
failed=0
for i in "${!STEPS[@]}"; do
    echo
    echo "${YELLOW}=== Step $((i + 1))/${#STEPS[@]}: ${STEPS[$i]} ===${NC}"
    if bash -c "${STEPS[$i]}"; then
        echo "${GREEN}[PASS]${NC} ${STEPS[$i]}"
    else
        echo "${RED}[FAIL]${NC} ${STEPS[$i]}"
        failed=$((failed + 1))
    fi
done

echo
if [ "$failed" -gt 0 ]; then
    echo "${RED}[FAIL]${NC} $failed of ${#STEPS[@]} steps failed"
    exit 1
fi
echo "${GREEN}[PASS]${NC} All ${#STEPS[@]} steps passed"
