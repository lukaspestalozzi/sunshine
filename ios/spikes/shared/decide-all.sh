#!/bin/bash
# Applies the rule of every spike in $SPIKES ("S1 S3") to the lines of all jobs together:
#   SPIKES="S3 S4" ios/spikes/shared/decide-all.sh <folder>
# where <folder> holds the artifacts of one or more runs (`gh run download <id> -D <folder>`).
# Fails when one of the spikes is not decided.
set -euo pipefail

folder=$1
shared=$(cd "$(dirname "$0")" && pwd)
summary=${GITHUB_STEP_SUMMARY:-/dev/null}
status=0
files=()
if [ -d "$folder" ]; then
  while IFS= read -r file; do files+=("$file"); done < <(find "$folder" -name lines.jsonl | sort)
fi
echo "${#files[@]} files of lines"
# Without any lines the rule says so itself; it takes the lines of its own spike.
if [ "${#files[@]}" -eq 0 ]; then files=(/dev/null); fi
for spike in $SPIKES; do
  echo "== $spike"
  text=$(node "$shared/decide.mjs" "$spike" "${files[@]}") || status=1
  echo "$text"
  printf '%s\n\n' "${text##*$'\n'}" >> "$summary"
done
exit "$status"
