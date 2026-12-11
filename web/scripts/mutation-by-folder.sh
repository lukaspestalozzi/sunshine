#!/bin/bash
# Mutation testing of the calculation folders of src/core, one after the other (run in a throw-away
# clone: Stryker rewrites the sources in place). A folder whose JSON exists is skipped, so a rerun
# after a restart resumes. Usage: scripts/mutation-by-folder.sh   (from web/)
cd "$(dirname "$0")/.." || exit 1
mkdir -p reports/mutation
for d in sun time geo sunshine elevation horizon overlay; do
  [ -f "reports/mutation/$d.json" ] && continue
  git checkout -q -- src
  echo "$(date -u +%H:%M:%S) start $d"
  MUTATE_DIR=$d nice -n 10 npx stryker run
  git checkout -q -- . ; git clean -fdq stryker-setup-* .stryker-tmp
  echo "$(date -u +%H:%M:%S) end $d"
done
echo "$(date -u +%H:%M:%S) all done"
