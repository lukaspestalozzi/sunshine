#!/usr/bin/env bash
# Ends the app in every way that Android and its user can, and looks at what the next start shows (VIEW-4, VIEW-5,
# ANDROID-3). A download survives each of them, and a restart of the phone (REG-5). Then it restores a backup of the app
# (PRIVACY-3), and takes its access to the location away (POS-2). The tests inside the phone can't do that, because they end
# with the app.
#
#   restarts.sh <apk>
set -euo pipefail

adb=$ANDROID_HOME/platform-tools/adb
app=com.sunshine.app
tiles=http://127.0.0.1:8123
alps='46.8182° N, 8.2275° E'
lake='46.4985° N, 7.7268° E'

phone() { "$adb" shell "$@"; }
fail() {
  trap - ERR
  echo "restarts.sh: $*" >&2
  screen >&2
  # Whether Android still has the job of a download, and what the job waits for.
  phone dumpsys jobscheduler $app | grep -A 40 'JOB #' >&2 || true
  exit 1
}
trap 'fail "line $LINENO"' ERR

# What a screen reader finds on the screen. While the app draws its first pictures, a slow phone finds nothing at all.
screen() {
  phone 'file=/data/local/tmp/screen.xml; rm -f $file
    for i in 1 2 3 4 5; do uiautomator dump $file > /dev/null; [ -f $file ] && break; sleep 2; done; cat $file'
}
# The control with this name, or nothing.
control() { grep -oE "(text|content-desc)=\"$1\"[^>]*" || true; }
view() { screen | grep -oE '[0-9.]+° [NS], [0-9.]+° [EW]' | head -n 1 || true; }

await() {
  local end=$((SECONDS + 90))
  until "$@"; do
    if ((SECONDS > end)); then fail "still waiting for: $*"; fi
    sleep 1
  done
}
shows() { [ "$(view)" = "$1" ]; }
card_is_open() { [ -n "$(screen | control Mapterhorn)" ]; }
settings_are_open() { [ -n "$(screen | control 'Keep screen on')" ]; }
search_is_open() { [ -n "$(screen | control Back)" ]; }
has_recent() { [ -n "$(screen | control Recent)" ]; }
has_no_region() { [ -n "$(screen | control 'No offline regions yet')" ]; }
left_the_alps() { [ -n "$(view)" ] && [ "$(view)" != "$alps" ]; }
is_asked() { screen | grep -q permission_allow_foreground_only_button; }
finds_the_lake() { [ -n "$(screen | control 'Oeschinensee[^"]*')" ]; }
# The app's files that hold this text.
files_with() { phone "run-as $app grep -rlF '$1' . 2> /dev/null" || true; }
is_gone() { [ -z "$(phone pidof $app || true)" ]; }

# Ends the app's process as Android does when it needs the memory.
kill_app() {
  sleep 5
  phone am kill $app
  await is_gone
}

# What the tile server was asked for since the download began, one line for each request.
requests() { curl -sS --noproxy 127.0.0.1 $tiles/log | grep -oE '"path":"/[0-9][^"]*' || true; }
count() { requests | wc -l; }
goes_on() { (($(count) >= before + 5)); }
is_complete() { [ -n "$(screen | control '[^"]* [0-9-]{10} · [^"]*')" ]; }
open_offline_maps() {
  tap Settings
  await settings_are_open
  tap 'Offline maps[^"]*'
}

# As a tap on the app's icon.
tap_icon() { phone am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n $app/.MainActivity > /dev/null; }
start() {
  tap_icon
  await shows "$1"
}
finds() {
  button=$(screen | control "$1")
  [ -n "$button" ]
}
tap() {
  local button left top right bottom bounds='.*bounds="\[\([0-9]*\),\([0-9]*\)\]\[\([0-9]*\),\([0-9]*\)\]".*'
  # Right after a start the page may be there before all of its buttons.
  await finds "$1"
  read -r left top right bottom < <(sed -n "s/$bounds/\1 \2 \3 \4/p" <<< "$button")
  phone input tap $(((left + right) / 2)) $(((top + bottom) / 2))
}
# Right after its first start a slow phone stands still for a second or two. The web view then takes the finger away from the
# page, and the map goes back to where it was.
swipe_moves_the_map() {
  phone input swipe $((width * 7 / 10)) $((height / 2)) $((width * 3 / 10)) $((height / 2)) 800
  sleep 3
  moved=$(view)
  [ -n "$moved" ] && [ "$moved" != "$alps" ]
}
expect_card() {
  sleep 2
  local now open=closed
  now=$(screen)
  [ -n "$(control 'Map information' <<< "$now")" ] || fail "$2: the page is not there"
  [ -z "$(control Mapterhorn <<< "$now")" ] || open=open
  [ "$open" = "$1" ] || fail "$2: the card is $open"
  echo "$2: $moved, card $open"
}

"$adb" install -r "$1" > /dev/null
phone pm clear $app > /dev/null
start "$alps"
read -r width height < <(phone wm size | sed -n 's/.*: \([0-9]*\)x\([0-9]*\).*/\1 \2/p')
await swipe_moves_the_map
tap 'Map information'
await card_is_open

phone input keyevent KEYCODE_HOME
kill_app
start "$moved"
expect_card open 'Android ended the app in the background'

tap Settings
await settings_are_open
phone input keyevent KEYCODE_HOME
kill_app
tap_icon
await settings_are_open
phone input keyevent KEYCODE_BACK
await shows "$moved"
expect_card open 'Android ended the app behind the settings, and Back led to the map'

phone input keyevent KEYCODE_BACK
kill_app
start "$moved"
expect_card closed 'Back'

tap Settings
await settings_are_open
phone am force-stop $app
await is_gone
start "$moved"
expect_card closed 'Force stop with the settings open'

tap Settings
await settings_are_open
tap 'Keep screen on'
phone input keyevent KEYCODE_BACK
await shows "$moved"
tap 'Search places'
await search_is_open
phone input text oeschinensee
await finds_the_lake
tap 'Oeschinensee[^"]*'
await shows "$lake"

if (($(phone getprop ro.build.version.sdk) >= 33)); then phone pm grant $app android.permission.POST_NOTIFICATIONS; fi
open_offline_maps
# As slow as this, the download lasts longer than all that follows.
curl -sS --noproxy 127.0.0.1 -X DELETE $tiles/log > /dev/null
curl -sS --noproxy 127.0.0.1 -X PUT -d '{"delay":1500}' $tiles/rule > /dev/null
tap 'Download visible area'
before=0
await goes_on
phone input keyevent KEYCODE_HOME
sleep 2
first=$(phone pidof $app)
phone kill -9 "$first"
before=$(count)
# Android gives the job back to its list and begins it when it next looks there (JobSchedulerService). On a phone in use
# that is soon. Here nothing else happens, so somebody unplugs the charger, until the phone restarts.
sleep 5
phone dumpsys battery unplug
await goes_on
[ "$(phone pidof $app)" != "$first" ] || fail 'the process did not end'
echo "The app's process ended during a download: it went on by itself after $before images"
"$(dirname "$0")/phone.sh" restart
before=$(count)
await goes_on
echo "The phone restarted: the download went on by itself after $before images"
phone am force-stop $app
await is_gone
sleep 2
before=$(count)
sleep 10
[ "$(count)" = "$before" ] || fail 'the download goes on after a force stop'
curl -sS --noproxy 127.0.0.1 -X PUT -d '{}' $tiles/rule > /dev/null
start "$lake"
open_offline_maps
await is_complete
again=$(($(count) - $(requests | sort -u | wc -l)))
# At each of the three ends, two requests to each of the two servers may have been on their way (NETW-4).
((again <= 12)) || fail "asked for $again images twice"
echo "Force stop: opening the app completed the region, $(count) requests, $again of them again"
phone input keyevent KEYCODE_BACK
await settings_are_open
phone input keyevent KEYCODE_BACK
await shows "$lake"

tap 'Search places'
await has_recent
phone input keyevent KEYCODE_HOME
sleep 5
[ -n "$(files_with Oeschinensee)" ] || fail 'the place is not saved'
[ -n "$(files_with 46.498)" ] || fail 'the last view is not saved'
# The phone's transport for tests keeps the backup on the phone, as the set 1.
phone bmgr enable true > /dev/null
phone bmgr transport com.android.localtransport/.LocalTransport > /dev/null
backup=$(phone bmgr backupnow $app)
[[ $backup == *"$app with result: Success"* ]] || fail "no backup: $backup"
phone pm clear $app > /dev/null
[ -z "$(files_with keepScreenOn)" ] || fail 'the app is not empty'
restored=$(phone bmgr restore 1 $app)
[[ $restored == *'restoreFinished: 0'* ]] || fail "nothing restored: $restored"
[ -n "$(files_with '&quot;keepScreenOn&quot;:true')" ] || fail 'the backup has no settings'
[ -z "$(files_with Oeschinensee)" ] || fail 'the backup has a place'
[ -z "$(files_with 46.498)" ] || fail 'the backup has the last view'
start "$alps"
tap 'Search places'
await search_is_open
sleep 2
if has_recent; then fail 'the backup has recent entries'; fi
# The phone's own Back would first take the keyboard away.
tap Back
await shows "$alps"
open_offline_maps
await has_no_region
echo 'Restored: the settings, and neither a place nor the last view nor a region'
phone input keyevent KEYCODE_BACK
await settings_are_open
phone input keyevent KEYCODE_BACK
await shows "$alps"
for kind in COARSE FINE; do phone pm grant $app android.permission.ACCESS_${kind}_LOCATION; done
tap 'My location'
# The simulated phone has a position of its own.
await left_the_alps
here=$(view)
phone input keyevent KEYCODE_HOME
sleep 5
for kind in FINE COARSE; do phone pm revoke $app android.permission.ACCESS_${kind}_LOCATION; done
await is_gone
start "$here"
sleep 3
now=$(screen)
[ -z "$(control '[^"]*ocation (access )?is [^"]*' <<< "$now")" ] || fail 'the withdrawn access has a notice'
tap 'My location'
await is_asked
echo "Access withdrawn: $here, and the next tap asks"

"$adb" uninstall $app > /dev/null
