#!/usr/bin/env bash
# The lifecycle probe (change `emulator-real-ends`): reads, on an emulator that emulator.sh started,
# what the platform does to the app's process, task and permissions when the app's process really
# ends, and prints it. It checks nothing and never fails on a finding: every probe prints its
# command, its output and its exit code. It runs the delivered app without the harness, so it first
# switches the emulator to airplane mode: the app must not reach a live server (QA-6).
#
#   android/scripts/emulator-probe-lifecycle.sh <profile> <app.apk>
#
# Probes, in this order:
#   1. airplane mode: whether the device then has no default network;
#   2. a withdrawal with the app in front: whether the process ends, whether the task stays, and
#      whether the platform starts the app again by itself;
#   3. a withdrawal with the app in the background: the same, and whether the platform keeps the
#      activity's saved state; then a force stop (as `am instrument` does): whether the task goes;
#   4. an update while the app is closed: whether the platform starts the app by itself;
#   5. a grant "only this time" through the real dialog, then the app in the background and its
#      cached process ended: when the platform takes the grant back (real seconds).
#
# Output: stdout, and android/reports/emulator/probe-lifecycle-<profile>.txt. Exit codes: 0 done;
# 2 a usage error.

set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/opt/android-sdk}}"
LOG_DIR="${EMULATOR_LOG_DIR:-$ROOT/android/reports/emulator}"
SERIAL="emulator-5554"
ADB="$SDK/platform-tools/adb"
PKG="com.sunshine.app"
FINE="android.permission.ACCESS_FINE_LOCATION"
COARSE="android.permission.ACCESS_COARSE_LOCATION"

[[ $# -eq 2 ]] || { echo "usage: android/scripts/emulator-probe-lifecycle.sh <profile> <app.apk>" >&2; exit 2; }
PROFILE="$1"
APK="$2"
[[ "$PROFILE" =~ ^[a-z0-9-]+$ ]] || { echo "emulator-probe-lifecycle.sh: bad profile name" >&2; exit 2; }
[[ -f "$APK" ]] || { echo "emulator-probe-lifecycle.sh: no APK at $APK" >&2; exit 2; }
mkdir -p "$LOG_DIR"
OUT="$LOG_DIR/probe-lifecycle-$PROFILE.txt"
exec > >(tee "$OUT") 2>&1

section() { printf '\n===== %s =====\n' "$*"; }
# Runs a command with a time limit, prints it, its output and its exit code.
probe() {
  echo "\$ $*"
  timeout 60 "$@"
  echo "[exit $?]"
}
sh_() { probe "$ADB" -s "$SERIAL" shell "$@"; }
quiet() { "$ADB" -s "$SERIAL" shell "$@" 2>&1; }

# What the platform holds of the app now: its process, its task and activity with saved state, and
# its location permissions with their flags.
state() {
  echo "--- state: $* ($(date +%T))"
  echo "pid: $(quiet pidof $PKG)"
  quiet "dumpsys activity activities" | grep -E "$PKG" | grep -E "Task\{|ActivityRecord|Hist" | head -6
  quiet "dumpsys activity activities" | grep -A40 "ActivityRecord{.*$PKG" | grep -oE "(haveState|state|stopped|finishing)=[A-Za-z0-9_]+" | sort -u | tr '\n' ' '
  echo
  quiet "dumpsys package $PKG" | grep -E "ACCESS_(FINE|COARSE)_LOCATION: granted" | sort -u
}

launch() {
  local component
  component="$(quiet "cmd package resolve-activity --brief -c android.intent.category.LAUNCHER $PKG" | tail -1 | tr -d '\r')"
  sh_ am start -W -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -f 0x10200000 -n "$component"
}

# Taps the view whose resource id is $1 (a test tag of the app, or an id of the permission
# controller), as UI Automator's dump gives its bounds.
tap_id() {
  quiet uiautomator dump /sdcard/probe-ui.xml > /dev/null
  local xml bounds
  xml="$(quiet cat /sdcard/probe-ui.xml)"
  bounds="$(printf '%s' "$xml" | grep -oE "resource-id=\"$1\"[^>]*bounds=\"\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]\"" | head -1 | grep -oE '\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]')"
  if [[ -z "$bounds" ]]; then
    echo "no view with id $1; the screen's ids:"
    printf '%s' "$xml" | grep -oE 'resource-id="[^"]+"' | sort -u | head -30
    return 1
  fi
  local x1 y1 x2 y2
  read -r x1 y1 x2 y2 <<< "$(printf '%s' "$bounds" | tr -c '0-9' ' ')"
  sh_ input tap $(( (x1 + x2) / 2 )) $(( (y1 + y2) / 2 ))
}

reset_app() {
  quiet am force-stop $PKG > /dev/null
  quiet pm revoke $PKG $FINE > /dev/null
  quiet pm revoke $PKG $COARSE > /dev/null
  quiet pm clear-permission-flags $PKG $FINE user-set user-fixed one-time > /dev/null
  quiet pm clear-permission-flags $PKG $COARSE user-set user-fixed one-time > /dev/null
  quiet logcat -c > /dev/null
}

kills() {
  echo "--- kills and process starts in the event log"
  quiet "logcat -d -b events" | grep -E "am_kill|am_proc_start|am_proc_died" | grep -E "$PKG" | tail -10
}

section "device"
sh_ getprop ro.build.version.sdk
sh_ getprop ro.build.fingerprint

section "1 airplane mode"
sh_ cmd connectivity airplane-mode enable
sleep 5
sh_ settings get global airplane_mode_on
sh_ "dumpsys connectivity | grep -i -m 3 'Active default network\|NetworkAgentInfo'"
probe "$ADB" -s "$SERIAL" install -r -g "$APK"
reset_app

section "2 withdrawal with the app in front"
sh_ pm grant $PKG $FINE
sh_ pm grant $PKG $COARSE
launch
sleep 6
state "in front"
sh_ pm revoke $PKG $FINE
sh_ pm revoke $PKG $COARSE
for s in 1 3 6 10; do sleep "$s"; state "$s s more after the withdrawal"; done
kills
sh_ "dumpsys activity exit-info $PKG | head -20"

section "3 withdrawal with the app in the background, then a force stop"
reset_app
sh_ pm grant $PKG $FINE
sh_ pm grant $PKG $COARSE
launch
sleep 6
sh_ input keyevent KEYCODE_HOME
sleep 3
state "in the background"
sh_ pm revoke $PKG $FINE
sh_ pm revoke $PKG $COARSE
for s in 1 3 6; do sleep "$s"; state "$s s more after the withdrawal"; done
kills
sh_ am force-stop $PKG
sleep 2
state "after a force stop"

section "4 an update while the app is closed"
reset_app
launch
sleep 6
sh_ input keyevent KEYCODE_HOME
sleep 2
sh_ am force-stop $PKG
sleep 2
state "closed"
quiet logcat -c > /dev/null
probe "$ADB" -s "$SERIAL" install -r "$APK"
for s in 1 3 6 10; do sleep "$s"; state "$s s more after the update"; done
kills

section "5 a grant only this time, then the background and the process's end"
reset_app
launch
sleep 8
tap_id "location-button"
sleep 3
tap_id "com.android.permissioncontroller:id/permission_allow_one_time_button"
sleep 3
state "granted once, in front"
sh_ "dumpsys package $PKG | grep -E 'ACCESS_(FINE|COARSE)_LOCATION' | sort -u"
sh_ input keyevent KEYCODE_HOME
for s in 5 10 20 30; do sleep "$s"; state "$s s more in the background"; done
sh_ am kill $PKG
for s in 2 3 5 10 20; do sleep "$s"; state "$s s more after the process ended"; done
kills
sh_ "logcat -d | grep -i -m 20 'OneTimePermission\|one.time'"

section "done"
sh_ cmd connectivity airplane-mode disable
