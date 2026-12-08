#!/bin/bash
# SessionStart hook for Claude Code on the web: installs the OpenSpec CLI.
# Idempotent: re-runs skip the install when the pinned version is already there.
set -euo pipefail

if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

# The version CI pins in .github/workflows/ci.yml; scripts/verify-local.sh refuses any other.
OPENSPEC_VERSION="2.3.0"
# Workflows the committed OpenSpec workflow files were generated with.
OPENSPEC_WORKFLOWS='["propose","explore","apply","update","sync","archive","verify"]'

export OPENSPEC_TELEMETRY=0

# --- OpenSpec CLI -----------------------------------------------------------
# The hook's stdout becomes context of the session, so npm's output is not passed on;
# errors still reach stderr and end the script.
if [ "$(openspec --version 2>/dev/null || true)" != "$OPENSPEC_VERSION" ]; then
  npm install -g --no-audit --no-fund "@fission-ai/openspec@${OPENSPEC_VERSION}" >/dev/null
fi
openspec config set profile custom >/dev/null
openspec config set workflows "$OPENSPEC_WORKFLOWS" >/dev/null
# OpenSpec 2.x installs its workflow skills per machine (~/.agents/skills), not in the repository.
openspec update >/dev/null

# --- Toolchain --------------------------------------------------------------
# The website lives in web/ (package.json, package-lock.json). Its dependencies are installed
# only when a file that decides them has changed since the last install. Its browser tests use
# the Chromium that the cloud image provides with Playwright.
if [ -f "$CLAUDE_PROJECT_DIR/web/package-lock.json" ]; then
  cd "$CLAUDE_PROJECT_DIR/web"
  hashes=node_modules/.session-start.sha256
  if ! sha256sum --check --status "$hashes" 2>/dev/null; then
    rm -f "$hashes"
    npm ci --no-audit --no-fund >/dev/null
    sha256sum ../.claude/hooks/session-start.sh package.json package-lock.json > "$hashes"
  fi
  cd "$CLAUDE_PROJECT_DIR"
fi

telemetry_off="export OPENSPEC_TELEMETRY=0"
if [ -n "${CLAUDE_ENV_FILE:-}" ] && ! grep -qxF "$telemetry_off" "$CLAUDE_ENV_FILE" 2>/dev/null; then
  echo "$telemetry_off" >> "$CLAUDE_ENV_FILE"
fi
