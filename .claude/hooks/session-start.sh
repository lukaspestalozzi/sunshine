#!/bin/bash
# SessionStart hook for Claude Code on the web. Before the first turn of a cloud session it
# installs what the checks and the OpenSpec workflows need, in the versions package.json pins:
#
#   1. npm (packageManager): the image's npm 10.9.9 crashes on later installs.
#   2. The root dependencies (npm ci), among them the OpenSpec CLI that package.json and
#      package-lock.json pin; scripts/verify-local.sh uses that copy.
#   3. The same OpenSpec CLI globally, so that `openspec` is on the PATH in every directory.
#   4. The global OpenSpec profile and workflows, which the skills are generated from.
#   5. The OpenSpec skills of that version. OpenSpec 2.3.0 installs them at user level
#      (~/.agents/skills, linked from ~/.claude/skills), not into the repository.
#
# Idempotent and fast: each install runs only when its result is missing or outdated, so a warm
# run only checks (about a second). A step that fails is logged on stderr and the session goes
# on; the next session start tries again. Before the first install the hook asks the registry
# once (npm ping, 15 s): if it does not answer, or an install runs into its time limit, the
# remaining installs are skipped, so a dead or slow network costs at most about NET_TIMEOUT.
# Stdout becomes context of the session, so it stays empty, except for one fixed line that names
# the steps that did not finish.
#
# Toolchain: Node itself comes from the cloud image; .nvmrc names the version CI uses.
set -uo pipefail

if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
    exit 0
fi

cd "${CLAUDE_PROJECT_DIR:-$(dirname "$0")/../..}" || exit 0

export OPENSPEC_TELEMETRY=0
# The workflows the OpenSpec skills are generated with.
OPENSPEC_WORKFLOWS='["propose","explore","apply","update","sync","archive","verify"]'
# The time limit of each step that uses the network, in seconds.
NET_TIMEOUT=60

failed=()
step_failed() {
    failed+=("$1")
    echo "session-start: $1 did not finish; the session continues without it" >&2
}

# Runs one install with the time limit, once the registry has answered. An install that runs
# into the time limit marks the network as unusable for the rest of this run.
network=unknown
install() { # install "<what>" <command...>
    local what="$1" code
    shift
    if [ "$network" = unknown ]; then
        if timeout 15 npm ping --fetch-retries=0 > /dev/null 2>&1; then
            network=yes
        else
            network=no
            echo "session-start: the npm registry does not answer; installs are skipped" >&2
        fi
    fi
    if [ "$network" = no ]; then
        step_failed "$what (skipped: registry unreachable or too slow)"
        return 1
    fi
    timeout "$NET_TIMEOUT" "$@" > /dev/null
    code=$?
    if [ "$code" -eq 124 ]; then network=no; fi
    if [ "$code" -ne 0 ]; then
        step_failed "$what"
        return 1
    fi
}

# The pins, read from package.json, so that they are written in one place only.
NPM_VERSION="$(node -p 'require("./package.json").packageManager.replace(/^npm@/, "")' 2> /dev/null)"
OPENSPEC_VERSION="$(node -p 'require("./package.json").devDependencies["@fission-ai/openspec"]' 2> /dev/null)"

# --- 1. npm -----------------------------------------------------------------------------------
if [ -z "$NPM_VERSION" ]; then
    step_failed "reading the npm version from package.json"
elif [ "$(npm --version 2> /dev/null)" != "$NPM_VERSION" ]; then
    install "installing npm ${NPM_VERSION}" npm install -g --no-audit --no-fund "npm@${NPM_VERSION}"
    hash -r
fi

# --- 2. Root dependencies, only when a file that decides them has changed ----------------------
# The hashes live inside node_modules/, so they disappear with the packages.
hashes=node_modules/.session-start.sha256
if ! sha256sum --check --status "$hashes" 2> /dev/null; then
    rm -f "$hashes"
    if install "installing the root dependencies (npm ci)" npm ci --no-audit --no-fund; then
        sha256sum .claude/hooks/session-start.sh package.json package-lock.json > "$hashes"
    fi
fi

# --- 3. OpenSpec CLI on the PATH --------------------------------------------------------------
if [ -z "$OPENSPEC_VERSION" ]; then
    step_failed "reading the OpenSpec version from package.json"
elif [ "$(openspec --version 2> /dev/null)" != "$OPENSPEC_VERSION" ]; then
    install "installing the OpenSpec CLI ${OPENSPEC_VERSION}" \
        npm install -g --prefer-offline --no-audit --no-fund "@fission-ai/openspec@${OPENSPEC_VERSION}"
    hash -r
fi

# --- 4. and 5. Profile, workflows and skills ---------------------------------------------------
# `openspec init` keeps openspec/config.yaml and the specs, and rewrites the user-level skills
# only when they differ from what this version and these workflows generate.
if [ -n "$OPENSPEC_VERSION" ] && [ "$(openspec --version 2> /dev/null)" = "$OPENSPEC_VERSION" ]; then
    { openspec config set profile custom && openspec config set workflows "$OPENSPEC_WORKFLOWS"; } \
        > /dev/null || step_failed "setting the OpenSpec profile and workflows"
    openspec init --tools claude < /dev/null > /dev/null ||
        step_failed "installing the OpenSpec skills"
fi

telemetry_off="export OPENSPEC_TELEMETRY=0"
if [ -n "${CLAUDE_ENV_FILE:-}" ] && ! grep -qxF "$telemetry_off" "$CLAUDE_ENV_FILE" 2> /dev/null; then
    echo "$telemetry_off" >> "$CLAUDE_ENV_FILE"
fi

if [ "${#failed[@]}" -gt 0 ]; then
    printf -v list '%s; ' "${failed[@]}"
    echo "The session start hook (.claude/hooks/session-start.sh) could not finish: ${list%; }." \
        "Run 'npx -y npm@${NPM_VERSION:-11.21.3} ci' before ./scripts/verify-local.sh."
fi
exit 0
