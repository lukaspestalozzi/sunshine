#!/bin/bash
# S1, links and Hands (design D6.9), on a macOS runner.
set -euo pipefail
exec "$(dirname "$0")/../shared/run-spike.sh" S1
