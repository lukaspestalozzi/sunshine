#!/bin/bash
# SessionStart hook for Claude Code on the web: installs the pinned tools of the repository root.
# Trust-critical (QA-8). Idempotent: a re-run with everything in place installs nothing.
#
# - pnpm in the version of `packageManager` in package.json;
# - the root devDependencies exactly as pnpm-lock.yaml records them (what CI installs), again only
#   when package.json, pnpm-lock.yaml or this hook changed since the last install;
# - the OpenSpec CLI of pnpm-lock.yaml also globally, because the generated OpenSpec skills call
#   `openspec` by name, with the profile and workflows the committed skills were generated with.
#
# Nothing goes to stdout: a hook's stdout becomes context of the session. Errors reach stderr and
# end the script.
set -euo pipefail

if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

cd "${CLAUDE_PROJECT_DIR:-$(dirname "$0")/../..}"

# Workflows the committed OpenSpec skills were generated with (openspec init --scope project).
OPENSPEC_WORKFLOWS='["propose","explore","apply","update","sync","archive","verify"]'

export OPENSPEC_TELEMETRY=0

# --- pnpm -------------------------------------------------------------------
pnpm_version="$(sed -n 's/.*"packageManager": *"pnpm@\([0-9.]*\)".*/\1/p' package.json)"
if [ "$(pnpm --version 2>/dev/null || true)" != "$pnpm_version" ]; then
  npm install -g --no-audit --no-fund "pnpm@${pnpm_version}" >/dev/null
fi

# --- The root devDependencies ------------------------------------------------
# The hash lives inside node_modules, so it disappears with the packages.
hashes=node_modules/.session-start.sha256
if ! sha256sum --check --status "$hashes" 2>/dev/null; then
  rm -f "$hashes"
  pnpm install --frozen-lockfile >/dev/null
  sha256sum .claude/hooks/session-start.sh package.json pnpm-lock.yaml > "$hashes"
fi

# --- The OpenSpec CLI on the PATH ---------------------------------------------
openspec_version="$(grep -oE '@fission-ai/openspec@[0-9][0-9.]*' pnpm-lock.yaml | head -n 1 | cut -d@ -f3)"
if [ "$(openspec --version 2>/dev/null || true)" != "$openspec_version" ]; then
  npm install -g --no-audit --no-fund "@fission-ai/openspec@${openspec_version}" >/dev/null
fi
openspec config set profile custom >/dev/null
openspec config set workflows "$OPENSPEC_WORKFLOWS" >/dev/null

telemetry_off="export OPENSPEC_TELEMETRY=0"
if [ -n "${CLAUDE_ENV_FILE:-}" ] && ! grep -qxF "$telemetry_off" "$CLAUDE_ENV_FILE" 2>/dev/null; then
  echo "$telemetry_off" >> "$CLAUDE_ENV_FILE"
fi
