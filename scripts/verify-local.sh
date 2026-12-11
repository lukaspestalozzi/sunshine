#!/bin/bash
# Local verification: every check that CI runs (.github/workflows/ci.yml), in the same order
# (PROJ-11). Run it before opening a pull request or pushing to a branch that has one.
#
#   1. openspec validate --all --strict   - OpenSpec specs and changes (CI job `specs`)
#   2. node --test tools/test/*.test.mjs  - the self-tests of the checks (CI job `checks`)
#   3. tools/lock-check.mjs origin/main   - the lock of the expected results (TEST-5)
#   4. tools/rule-check.mjs               - every rule has a requirement (TEST-2, TEST-3)
#   5. tools/generate-features.mjs and tools/scenario-check.mjs
#                                         - the runnable copies of the scenarios (TEST-1)
#   6. tools/manual-checks-check.mjs      - the list of manual checks (TEST-8)
#   7. tools/pr-summary.mjs origin/main   - the trust-critical files and scenarios that the
#                                           branch touches; it lists and never fails
#   8. the website (CI job `web`, in web/): format:check, lint, typecheck, test:unit,
#      test:harness, test:bdd-support, and the production build with its checks
#   9. the cases (CI job `cases`): test:cases, the B.9 smoke test (test:b9), then the report
#      check of the cases (--kind case)
#  10. the scenarios (CI job `scenarios`): build:e2e, then test:scenarios
#  11. the timing scenarios (CI job `timing`): test:timing, serial on one worker (PERF-1)
#  12. the app's headline at Interlaken shows REF-60 (CI job `timing`, spec 9.6): test:ref60,
#      which leaves web/test-results/ref60-headline.png and ref60-headline.txt
#  13. the report (CI job `report`): the parts are merged and the complete report check of
#      TEST-7 runs over the cases and the scenarios, without --kind
#
# Steps 8 to 13 need `npx -y npm@11.21.3 ci` in web/ and, for 10 to 12, the browsers that
# Playwright 1.65.1 pins: `PLAYWRIGHT_BROWSERS_PATH=<dir> npx playwright install chromium firefox
# webkit` in web/ once, and the same PLAYWRIGHT_BROWSERS_PATH exported when you run this script.
# CI runs the scenarios in 4 shards (`--shard=i/4`, dealt out in turn by test/bdd/support/shard.ts),
# each with Playwright's default of 2 workers on a 4-core runner; locally the 4 shards run as one
# run with `--workers=2` (SUNSHINE_E2E_WORKERS changes it), so every scenario runs once, with CI's
# parallelism per run. The port of the
# scenarios' server is SUNSHINE_E2E_PORT (default 47000). The scenarios fail until the features
# they test are built: that is expected. The report check's exit status says how (1 incomplete,
# 3 failed tests), as in CI.
#
# --no-browser is a local convenience that CI does not offer: it leaves out steps 10 to 13 (the
# scenarios, the timing scenarios, the REF-60 headline check and the complete report check) for a
# machine without the browsers. CI always runs them, and so does the script by default.
#
# The lock and the listing compare with origin/main, as CI does on a push; for a pull request
# CI compares with its base branch. Run `git fetch origin` first so that origin/main is current.
#
# Until openspec/specs/ holds the requirements of every rule (change add-specs), step 4 fails:
# that is the expected state, not a fault of the check.
#
# Each later change that adds a CI job adds its steps here, in the order of the CI file.
#
# Usage:
#   ./scripts/verify-local.sh          # all steps
#   ./scripts/verify-local.sh --quick  # the OpenSpec validation only
#   ./scripts/verify-local.sh --no-browser  # everything but the browser steps (steps 10 to 13)
#
# Requirements: Node 22.23.5 (.nvmrc) and the root dependencies, installed with npm 11.21.3:
# `npx -y npm@11.21.3 ci`. They bring the OpenSpec CLI in the version that package.json pins.
# The script puts node_modules/.bin first on the PATH, so it uses that CLI, as CI does.

set -u
PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PROJECT_DIR"
export PATH="$PROJECT_DIR/node_modules/.bin:$PATH"

# The file that pins the OpenSpec CLI (devDependencies, exact version; package-lock.json locks
# it). CI installs from the same lockfile, so this script refuses any other version.
MANIFEST="package.json"

if [ -t 1 ]; then
    RED=$'\033[0;31m' GREEN=$'\033[0;32m' YELLOW=$'\033[1;33m' NC=$'\033[0m'
else
    RED='' GREEN='' YELLOW='' NC=''
fi

# One shell command line per step, in CI's order. Put a step that contains $ or backticks in
# single quotes, so that it is expanded when the step runs and not when this script starts.
STEPS=(
    "openspec validate --all --strict --no-interactive"
    'node --test --test-reporter=spec "tools/test/*.test.mjs"'
    "node tools/lock-check.mjs origin/main"
    "node tools/rule-check.mjs"
    "node tools/generate-features.mjs build/features && node tools/scenario-check.mjs build/features"
    "node tools/manual-checks-check.mjs"
    "node tools/pr-summary.mjs origin/main"
)
# The website's steps, in CI's order (jobs web, cases, scenarios, timing, report).
WEB_STEPS=(
    "cd web && npm run format:check"
    "cd web && npm run lint"
    "cd web && npm run typecheck"
    "cd web && npm run test:unit"
    "cd web && npm run test:harness"
    "cd web && npm run test:bdd-support"
    "cd web && npm run build"
    "cd web && npm run test:cases"
    "cd web && npm run test:b9"
    "node tools/report-check.mjs --kind case web web/test-results/cases-report.json"
)
# One run id for the parts of this run, so that the merge takes no part of an earlier run; the
# parts of earlier runs are removed first.
BROWSER_STEPS=(
    "rm -rf web/test-results/scenarios && cd web && npm run build:e2e && npm run test:scenarios -- --workers=\${SUNSHINE_E2E_WORKERS:-2}"
    "cd web && npm run test:timing"
    "cd web && npm run test:ref60"
    'node web/test/bdd/support/merge-reports.mjs --run-id "$SUNSHINE_RUN_ID" && node tools/report-check.mjs web web/test-results/cases-report.json web/test-results/scenarios-report.json'
)
STEPS+=("${WEB_STEPS[@]}" "${BROWSER_STEPS[@]}")
# The quick step: the OpenSpec validation, which every change of the specs needs first. The
# version check below applies only to runs that include the OpenSpec step.
QUICK_STEPS=(
    "openspec validate --all --strict --no-interactive"
)

case "${1:-}" in
    "") ;;
    --quick) STEPS=("${QUICK_STEPS[@]}") ;;
    --no-browser) STEPS=("${STEPS[@]:0:${#STEPS[@]}-${#BROWSER_STEPS[@]}}") ;;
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

# Only where a step runs the OpenSpec CLI: it must be the version CI installs, so that both
# validate by the same rules.
if printf '%s\n' "${STEPS[@]}" | grep -q '^openspec '; then
    if ! command -v node > /dev/null; then
        echo "${RED}[FAIL]${NC} node not found: install Node $(cat .nvmrc 2> /dev/null)"
        exit 1
    fi
    OPENSPEC_VERSION="$(node -p 'require("./package.json").devDependencies?.["@fission-ai/openspec"] ?? ""' 2> /dev/null)"
    if ! [[ "$OPENSPEC_VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
        echo "${RED}[FAIL]${NC} no exact @fission-ai/openspec version in the devDependencies of $MANIFEST" \
            "(found: '${OPENSPEC_VERSION}')"
        exit 1
    fi
    installed="$(openspec --version 2> /dev/null || true)"
    if [ "$installed" != "$OPENSPEC_VERSION" ]; then
        echo "${RED}[FAIL]${NC} openspec ${installed:-not found}, $MANIFEST pins $OPENSPEC_VERSION:" \
            "npx -y npm@11.21.3 ci"
        exit 1
    fi
fi
export OPENSPEC_TELEMETRY=0
SUNSHINE_RUN_ID="local-$(date +%s)-$$"
export SUNSHINE_RUN_ID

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
