#!/bin/bash
# Throwaway: what GitHub's macOS runner can do for the iOS scenarios. Every finding is a PROBE line.
cd "$(dirname "$0")"; set -uo pipefail
now() { python3 -c 'import time;print(time.time())'; }
span() { python3 -c "print('PROBE time $1 s', round($(now)-$2,1))"; }
echo "PROBE host $(sw_vers -productVersion) $(uname -m) cpus $(sysctl -n hw.ncpu) mem $(($(sysctl -n hw.memsize)/1073741824)) GB"
xcodebuild -version | sed 's/^/PROBE /'; xcrun simctl list runtimes | sed 's/^/PROBE /'
RT=$(xcrun simctl list runtimes -j | python3 -c 'import json,sys;print([r["identifier"] for r in json.load(sys.stdin)["runtimes"] if r["platform"]=="iOS"][-1])')
mk() { xcrun simctl create "$1" "com.apple.CoreSimulator.SimDeviceType.$2" "$RT" 2>&1; }
t=$(now); brew install xcodegen >/dev/null 2>&1; span "brew xcodegen" $t; xcodegen generate -q
B="xcodebuild -project Probe.xcodeproj -scheme Probe -derivedDataPath dd -destination generic/platform=iOS\ Simulator"
t=$(now); eval "$B build-for-testing" > build.log 2>&1 || { grep -E "error" build.log | sort -u | head -20; exit 1; }; span "clean build" $t
sed -i '' 's/Text("Body")/Text("Body ")/' App/App.swift; t=$(now); eval "$B build-for-testing" > build2.log 2>&1; span "incremental build" $t; sed -i '' 's/Text("Body ")/Text("Body")/' App/App.swift; eval "$B build-for-testing" > build3.log 2>&1
python3 host.py & HP=$!
RUN=$(ls dd/Build/Products/*.xctestrun)
P=$(mk P17 iPhone-17); PAD=$(mk PAD iPad-A16); echo "PROBE devices $P $PAD"
for d in iPhone-SE-3rd-generation iPhone-16 iPhone-17-Pro-Max; do echo "PROBE create $d: $(mk X-$d $d)"; done
t=$(now); xcrun simctl boot $P; xcrun simctl bootstatus $P >/dev/null; span "boot iphone" $t
tst() { local t=$(now); xcodebuild test-without-building -xctestrun "$RUN" -destination "id=$1" -only-testing:"$2" -resultBundlePath "out/$3.xcresult" > "out/$3.log" 2>&1; echo "PROBE $3 exit $?"; grep -E "PROBE|error:|Test Case.*(passed|failed)" "out/$3.log"; span "$3 whole xcodebuild" $t; }
mkdir -p out
tst $P ProbeHostTests host
for n in 1Speed 2Restoration 3Location 4ContinuedTask 5DeviceSettings; do tst $P ProbeUITests/UITests/test$n $n; done
t=$(now); xcrun simctl shutdown $P; xcrun simctl boot $P; xcrun simctl bootstatus $P >/dev/null; span "restart iphone" $t
xcrun simctl shutdown $P; t=$(now); xcrun simctl boot $PAD; xcrun simctl bootstatus $PAD >/dev/null; span "boot ipad" $t
tst $PAD ProbeUITests/UITests/test6IPadWindow ipad
xcrun simctl boot $P; xcrun simctl bootstatus $P >/dev/null
tst $PAD ProbeUITests/UITests/test1Speed two-a & A=$!; tst $P ProbeUITests/UITests/test1Speed two-b; wait $A
for x in out/*.xcresult; do xcrun xcresulttool export attachments --path $x --output-path "shots/$(basename $x .xcresult)" >/dev/null 2>&1; done
kill $HP
