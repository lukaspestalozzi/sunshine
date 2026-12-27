#!/bin/bash
# TEMPORARY: puts the notes and the test into the app of the version in <folder>.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
cp "$here/Diag.swift" "$1/ios/App/"
cp "$here/DiagnosisUITests.swift" "$1/ios/UITests/"
python3 - "$1/ios/App/AppDelegate.swift" <<'PY'
import sys
path = sys.argv[1]
text = open(path).read()
before = "        screen.open(isLaunch:"
assert text.count(before) == 1
open(path, 'w').write(text.replace(before, "        diagConnect(session)\n" + before))
PY
