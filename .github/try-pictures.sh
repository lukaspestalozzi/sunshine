#!/bin/bash
# Temporary: which page makes the screenshot of the picture test time out? The new one, that of 0.9.0, and the new one
# without the layer of the overlay, three times each in turn, each time on a newly started iPhone.
set -x
T="$RUNNER_TEMP"; DEST='platform=iOS Simulator,name=iPhone 17'
git worktree add "$T/old" 25e02bb
git worktree add "$T/bare" HEAD
sed -i '' '/map.addLayer(new OverlayLayer/d' "$T/bare/app/src/ui/MapView.tsx"
for one in old bare; do (cd "$T/$one/app" && pnpm install --frozen-lockfile >/dev/null && npx vite build | tail -1); done
xcodebuild build-for-testing -project ios/Sunshine.xcodeproj -derivedDataPath "$T/build" -scheme Sunshine -destination "$DEST" | tail -3
APP="$T/build/Build/Products/Release-iphonesimulator/Sunshine.app"
ls "$APP"
cp -R "$APP/dist" "$T/new-dist"
set +x
for round in 1 2 3; do
  for page in new old bare; do
    case $page in new) from="$T/new-dist";; *) from="$T/$page/app/dist";; esac
    rm -rf "$APP/dist"; cp -R "$from" "$APP/dist"
    xcrun simctl shutdown all; xcrun simctl bootstatus 'iPhone 17' -b >/dev/null
    xcrun simctl uninstall booted com.sunshine.app
    begin=$SECONDS
    if [ $((round * 1)) = 2 ]; then sleep 60; fi
    xcodebuild test-without-building -project ios/Sunshine.xcodeproj -derivedDataPath "$T/build" -scheme Sunshine \
      -destination "$DEST" -resultBundlePath "$T/try-$round-$page.xcresult" > "$T/try.log" 2>&1 &
    test=$!
    while kill -0 $test 2>/dev/null; do
      sleep 10
      echo "LOAD $round $page $((SECONDS - begin)) s: $(sysctl -n vm.loadavg) $(ps -Aro %cpu,comm | sed 1d | head -4 | awk '{n=split($2,a,"/"); printf "%s %s; ", a[n], $1}')"
    done
    wait $test && result=passed || result=FAILED
    echo "TRY $round $page: $result after $((SECONDS - begin)) s; $(grep -oE 'Failed to get screenshot.*|test case .testPictures.* (passed|failed).*|error: .*' "$T/try.log" | head -2 | tr '\n' ' ')"
    if [ $result = FAILED ]; then
      xcrun simctl spawn booted log show --last 3m --predicate 'messageType == error OR messageType == fault' --style compact 2>/dev/null \
        | grep -iE 'gpu|metal|render|webkit|backboard|watchdog|jetsam|memory' | tail -40
    fi
  done
done
