#!/bin/bash
# TEMPORARY: puts the notes into the app of the version in <folder>.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
cp "$here/Diag.swift" "$1/ios/App/"
cp "$here/DiagnosisUITests.swift" "$1/ios/UITests/"
python3 - "$1/ios/App/AppDelegate.swift" <<'PY'
import sys
path = sys.argv[1]
text = open(path).read()
for before, after in [
    ("        screen.open(isLaunch:", "        diagConnect(session, options)\n        screen.open(isLaunch:"),
    ('        NSUserActivity(activityType: "com.sunshine.app.map")', '        diag("asked for the activity")\n        return NSUserActivity(activityType: "com.sunshine.app.map")'),
]:
    assert text.count(before) == 1, before
    text = text.replace(before, after)
open(path, 'w').write(text)
PY
