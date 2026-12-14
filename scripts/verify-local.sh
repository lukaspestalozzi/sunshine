#!/bin/bash
# Local verification: every check that CI runs (.github/workflows/ci.yml), in the same order and
# with the same pinned tools (GEN-9). Trust-critical (QA-8).
#
#   1. openspec validate --all --strict   - OpenSpec specs and changes (CI job `specs`)
#   2. node --test tools/spec/test/       - the spec tooling's own tests (CI job `specs`)
#   3. node tools/spec/lint.mjs           - format and steps of every scenario (CI job `specs`)
#
# Usage:
#   ./scripts/verify-local.sh          # all steps; run before a pull request is opened or pushed
#   ./scripts/verify-local.sh --quick  # the quick local check (DX-3: at most 1 min)
#
# Requirements: Node 22.20 or newer and pnpm, then `pnpm install --frozen-lockfile` in the
# repository root. The OpenSpec CLI is taken from node_modules/.bin; its version must be the one
# pnpm-lock.yaml records, which is what CI installs.
#
# Adding a step: one line in STEPS below (and in QUICK_STEPS if it belongs to the quick check),
# in the same commit as its CI job.

set -u
PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PROJECT_DIR"

# The file that pins the OpenSpec version. CI installs that version, so this script refuses another.
PIN_FILE="pnpm-lock.yaml"
# The root devDependencies come first, as with `pnpm exec` on CI.
export PATH="$PROJECT_DIR/node_modules/.bin:$PATH"

if [ -t 1 ]; then
    RED=$'\033[0;31m' GREEN=$'\033[0;32m' YELLOW=$'\033[1;33m' NC=$'\033[0m'
else
    RED='' GREEN='' YELLOW='' NC=''
fi

# One shell command line per step, in CI's order. Put a step that contains $ or backticks in
# single quotes, so that it is expanded when the step runs and not when this script starts.
STEPS=(
    "openspec validate --all --strict --no-interactive"
    "node --test tools/spec/test/"
    "node tools/spec/lint.mjs"
)
# The steps of --quick: the fastest checks, together at most 1 min (DX-3).
QUICK_STEPS=(
    "openspec validate --all --strict --no-interactive"
    "node --test tools/spec/test/"
    "node tools/spec/lint.mjs"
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

# Only where a step runs the OpenSpec CLI: it must be the version CI installs, so that both
# validate by the same rules.
if printf '%s\n' "${STEPS[@]}" | grep -q '^openspec '; then
    OPENSPEC_VERSION="$(grep -oE '@fission-ai/openspec@[0-9][0-9.]*' "$PIN_FILE" 2> /dev/null | head -n 1 | cut -d@ -f3)"
    if [ -z "$OPENSPEC_VERSION" ]; then
        echo "${RED}[FAIL]${NC} no pinned OpenSpec version found in $PIN_FILE"
        exit 1
    fi
    installed="$(openspec --version 2> /dev/null || true)"
    if [ "$installed" != "$OPENSPEC_VERSION" ]; then
        echo "${RED}[FAIL]${NC} openspec ${installed:-not found}, CI uses $OPENSPEC_VERSION:" \
            "run pnpm install --frozen-lockfile in $PROJECT_DIR"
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
