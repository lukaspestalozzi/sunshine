#!/usr/bin/env bash
# Ends the app in every way that Android and its user can, and looks at what the next start shows (VIEW-4, VIEW-5,
# ANDROID-3). The tests inside the phone can't do that, because they end with the app.
#
#   restarts.sh <apk>
set -euo pipefail

adb=$ANDROID_HOME/platform-tools/adb
app=com.sunshine.app
alps='46.8182° N, 8.2275° E'

phone() { "$adb" shell "$@"; }
fail() {
  echo "restarts.sh: $*" >&2
  screen >&2
  exit 1
}

# What a screen reader finds on the screen.
screen() { phone 'rm -f /data/local/tmp/screen.xml; uiautomator dump /data/local/tmp/screen.xml > /dev/null; cat /data/local/tmp/screen.xml'; }
view() { screen | grep -oE '[0-9.]+° [NS], [0-9.]+° [EW]' | head -n 1; }
card_is_open() { screen | grep -q Mapterhorn; }

await() {
  local end=$((SECONDS + 90))
  until "$@"; do
    if ((SECONDS > end)); then fail "still waiting for: $*"; fi
    sleep 1
  done
}
shows() { [ "$(view)" = "$1" ]; }
is_gone() { [ -z "$(phone pidof $app || true)" ]; }

# As a tap on the app's icon.
start() {
  phone am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n $app/.MainActivity > /dev/null
  await shows "$1"
}
expect_card() {
  sleep 2
  if card_is_open; then open=open; else open=closed; fi
  [ "$open" = "$1" ] || fail "$2: the card is $open"
  echo "$2: $moved, card $open"
}

"$adb" install -r "$1" > /dev/null
phone pm clear $app > /dev/null
start "$alps"
read -r width height < <(phone wm size | sed -n 's/.*: \([0-9]*\)x\([0-9]*\).*/\1 \2/p')
phone input swipe $((width * 7 / 10)) $((height * 6 / 10)) $((width * 3 / 10)) $((height * 6 / 10)) 800
sleep 3
moved=$(view)
[ "$moved" != "$alps" ] || fail "the map did not move"
bounds=$(screen | grep -oE 'text="Map information"[^>]*bounds="[^"]*"' | grep -oE '[0-9]+' | tail -n 4 | tr '\n' ' ')
read -r left top right bottom <<< "$bounds"
phone input tap $(((left + right) / 2)) $(((top + bottom) / 2))
await card_is_open

phone input keyevent KEYCODE_HOME
sleep 5
phone am kill $app
await is_gone
start "$moved"
expect_card open 'Android ended the app in the background'

phone input keyevent KEYCODE_BACK
sleep 3
start "$moved"
expect_card closed 'Back'

phone am force-stop $app
await is_gone
start "$moved"
expect_card closed 'Force stop'

"$adb" uninstall $app > /dev/null
