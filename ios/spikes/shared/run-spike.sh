#!/bin/bash
# Runs one spike of design D6.9 on this Mac: ios/spikes/shared/run-spike.sh S1
# (each ios/spikes/s<n>/run.sh calls it). Every measurement is a JSON line; the last line is the
# decision. What the run leaves is in ios/spikes/s<n>/out/.
set -euo pipefail

spike=$1
shared=$(cd "$(dirname "$0")" && pwd)
folder=$shared/../s${spike#S}
out=${SPIKE_OUT:-$folder/out}
rm -rf "$folder/work" "$out"
mkdir -p "$out"
# The run ends by itself after 55 min, so that its job (60 min) still uploads what it has.
SPIKE_END=${SPIKE_END:-$(($(date +%s) + 55 * 60))}
export SPIKE_END

status=0
for command in "sw_vers" "uname -m" "sysctl -n hw.ncpu hw.memsize" "xcode-select -p" "xcodebuild -version" "node --version"; do
  echo "$ $command"
  $command || status=$?
done
echo "$ node ios/spikes/s${spike#S}/drive.mjs"
node "$folder/drive.mjs" 2>&1 || status=$?
touch "$out/lines.jsonl"
echo "$ node ios/spikes/shared/decide.mjs $spike"
node "$shared/decide.mjs" "$spike" "$out/lines.jsonl" || status=$?
exit "$status"
