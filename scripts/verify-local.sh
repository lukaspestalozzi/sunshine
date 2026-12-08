#!/bin/bash
# Local verification: the same checks as CI (.github/workflows/ci.yml), in the same order.
#
#   1. openspec validate --all --strict   - OpenSpec specs and changes (CI job `specs`)
#
# Further steps are added by the changes that add the checks of CI's other jobs.
#
# Usage:
#   ./scripts/verify-local.sh          # all steps; run before every push
#   ./scripts/verify-local.sh --quick  # the fastest step only
#
# Requirements: the OpenSpec CLI in the version pinned in .github/workflows/ci.yml
# (`npm install -g @fission-ai/openspec@<that version>`).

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
)
# The fastest check that exists: usually the formatter or the linter, else the tests. The version
# check below applies only to runs that include the OpenSpec step.
QUICK_STEPS=(
    "openspec validate --all --strict --no-interactive"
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
