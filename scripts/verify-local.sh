#!/bin/bash
# Local verification: every check that CI runs (.github/workflows/ci.yml), in the same order
# (PROJ-11). Run it before opening a pull request or pushing to a branch that has one.
#
#   1. openspec validate --all --strict   - OpenSpec specs and changes (CI job `specs`)
#
# Each later change that adds a CI job adds its steps here, in the order of the CI file, and
# points --quick at the fastest step.
#
# Usage:
#   ./scripts/verify-local.sh          # all steps
#   ./scripts/verify-local.sh --quick  # the fastest step only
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
)
# The fastest check that exists. While the OpenSpec validation is the only step, it is also the
# quick one. The version check below applies only to runs that include the OpenSpec step.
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
