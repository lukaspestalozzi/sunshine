#!/usr/bin/env bash
# Stage 4.0's probes of change emulator-driver (design-stages-4-5.md section 5): reads, on an
# emulator that emulator.sh started, what the platform does to the delivered app's process, task,
# jobs and freezer state when its process ends or is frozen, and prints it as PROBE lines. It checks
# nothing and never fails on a finding. The app runs without the harness, in airplane mode, so it
# reaches no live server (QA-6).
#
#   android/scripts/emulator-probe-stage4.sh <profile> <app-release.apk>
#
# Output: stdout, and android/reports/emulator/probe-stage4-<profile>.txt.

set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/opt/android-sdk}}"
LOG_DIR="${EMULATOR_LOG_DIR:-$ROOT/android/reports/emulator}"
SERIAL="emulator-5554"
ADB="$SDK/platform-tools/adb"
PKG="com.sunshine.app"

[[ $# -eq 2 ]] || { echo "usage: emulator-probe-stage4.sh <profile> <app.apk>" >&2; exit 2; }
PROFILE="$1"
APK="$2"
mkdir -p "$LOG_DIR"
exec > >(tee "$LOG_DIR/probe-stage4-$PROFILE.txt") 2>&1

section() { printf '\n===== %s (%s) =====\n' "$*" "$(date +%T)"; }
a() { timeout 90 "$ADB" -s "$SERIAL" "$@" < /dev/null; }
q() { a shell "$@" 2>&1 | tr -d '\r'; }
sh_() { echo "\$ $*"; q "$@"; echo "[exit ${PIPESTATUS[0]}]"; }
probe() { echo "PROBE $PROFILE $*"; }
API="$(q getprop ro.build.version.sdk)"

jobcmd() { local verb="$1" id="$2"; if (( API >= 34 )); then sh_ cmd jobscheduler "$verb" -f -n androidx.work.systemjobscheduler "$PKG" "$id"; else sh_ cmd jobscheduler "$verb" -f "$PKG" "$id"; fi; }
jobtimeout() { local id="$1"; if (( API >= 34 )); then sh_ cmd jobscheduler timeout -n androidx.work.systemjobscheduler "$PKG" "$id"; else sh_ cmd jobscheduler timeout "$PKG" "$id"; fi; }
pidof_app() { q "pidof $PKG" | head -1; }
task_lines() { q "dumpsys activity activities" | grep -E "$PKG" | grep -E "Task\{|TaskRecord|ActivityRecord|Hist" | head -6; }
task_id() { q "dumpsys activity recents" | grep -E "$PKG" | grep -oE "(Task\{[0-9a-f]+ #|TaskRecord\{[0-9a-f]+ #)[0-9]+" | grep -oE "[0-9]+$" | head -1; }
stack_id() { q "am stack list" | grep -E "$PKG" -B3 | grep -oE "Stack id=[0-9]+" | grep -oE "[0-9]+" | head -1; }
saved() { q "dumpsys activity activities" | grep -A40 "ActivityRecord{.*$PKG" | grep -oE "(haveState|state|stopped|finishing)=[A-Za-z0-9_]+" | sort -u | tr '\n' ' '; }
exit_info() { if (( API >= 30 )); then q "dumpsys activity exit-info $PKG" | grep -E "reason=|description=|timestamp=|status=" | head -6; else echo "(no exit-info before API 30)"; fi; }
proc_starts() { q "logcat -b events -d" | grep -E "am_proc_start.*$PKG" | tail -${1:-5}; }
jobs() { q "dumpsys jobscheduler $PKG" | grep -E "JOB |Required constraints|Unsatisfied|Pending|Running|Ready|enqueue|backoff|Satisfied constraints|Pending queue" | head -14; }
job_id() { q "dumpsys jobscheduler $PKG" | grep -E "^ *JOB #?[^ ]*/[0-9]+:? .*$PKG" | grep -v "Pending" | head -1 | sed -E 's#^ *JOB \#?[^/ ]*/([0-9]+).*#\1#'; }
fg() { q "dumpsys activity services $PKG" | grep -E "ServiceRecord|isForeground|foregroundId|createTime" | head -6; }
state() {
  echo "--- state: $* ($(date +%T))"
  echo "pid: $(pidof_app)"
  task_lines
  echo "saved: $(saved)"
}
launch() {
  local component
  component="$(q "cmd package resolve-activity --brief -c android.intent.category.LAUNCHER $PKG" | tail -1)"
  sh_ am start -W -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -f 0x10200000 -n "$component"
}
home() { q "input keyevent KEYCODE_HOME" > /dev/null; sleep 2; }
kill9() { local p; p="$(pidof_app)"; [[ -n "$p" ]] && q "kill -9 $p"; echo "killed $p"; }
fresh() { q "am force-stop $PKG" > /dev/null; q "logcat -b events -c" > /dev/null; sleep 1; }

section "setup (API $API)"
a root; sleep 3; a wait-for-device
sh_ settings put global airplane_mode_on 1
sh_ am broadcast -a android.intent.action.AIRPLANE_MODE --ez state true
sh_ cmd connectivity airplane-mode enable
a install -r -g "$APK" | tail -1
sh_ appops set "$PKG" POST_NOTIFICATION allow

# R3=1 runs only P3d, P4 and P7 (the later rounds of the probe).
R3="${R3:-0}"
if (( R3 == 0 )); then
# ---------------------------------------------------------------- P1
section "P1 am stack remove after Home"
fresh; launch; sleep 3; home
state "after Home"
TID="$(task_id)"; SID="$(stack_id)"
echo "task id: $TID  stack id: $SID"
sh_ am stack list | head -20
if (( API >= 31 )); then sh_ am stack remove "$TID"; else sh_ am stack remove "$SID"; fi
sleep 3
state "after stack remove"
exit_info
probe "P1 home+remove: pid=[$(pidof_app)] task=[$(task_id)] exit=[$(exit_info | head -2 | tr '\n' ' ')]"
if (( API < 31 )); then
  fresh; launch; sleep 3; home
  TID="$(task_id)"
  echo "API $API: remove by task id $TID"
  sh_ am stack remove "$TID"; sleep 3
  probe "P1 api<31 remove-by-taskid: pid=[$(pidof_app)] task=[$(task_id)]"
fi

# ---------------------------------------------------------------- P2
section "P2 SIGKILL in front"
fresh; launch; sleep 4
state "in front"
kill9; sleep 2
state "2 s after SIGKILL in front"
sleep 28
state "30 s after SIGKILL in front"
exit_info
proc_starts 5
probe "P2 front: pid30s=[$(pidof_app)] task=[$(task_id)] saved=[$(saved)] starts=[$(proc_starts 3 | wc -l)]"

section "P2 SIGKILL in background"
fresh; launch; sleep 4; home
state "background"
kill9; sleep 2
state "2 s after SIGKILL in background"
sleep 28
state "30 s after"
exit_info
probe "P2 background: pid30s=[$(pidof_app)] task=[$(task_id)] saved=[$(saved)]"
launch; sleep 3
state "relaunch after background SIGKILL"
probe "P2 background relaunch: saved=[$(saved)]"

section "P2 am kill on a cached process"
fresh; launch; sleep 4; home; sleep 5
echo "oom/proc state: $(q "dumpsys activity processes $PKG" | grep -oE "(procState|curProcState|setProcState|adj)=[^ ]+" | head -4 | tr '\n' ' ')"
sh_ am kill "$PKG"; sleep 3
probe "P2 am-kill cached: pid=[$(pidof_app)] task=[$(task_id)] exit=[$(exit_info | head -2 | tr '\n' ' ')]"

# ---------------------------------------------------------------- P3
section "P3 freezer"
sh_ settings get global cached_apps_freezer
sh_ device_config get activity_manager_native_boot use_freezer
sh_ device_config get activity_manager freeze_debounce_timeout
q "dumpsys activity" | grep -iE "freez" | head -8
fresh; launch; sleep 4; home; sleep 15
P="$(pidof_app)"
echo "pid $P"
q "dumpsys activity processes $PKG" | grep -iE "frozen|freez|isFreezeExempt|mShouldNotFreeze" | head -6
q "logcat -b events -d" | grep -E "am_freeze|am_unfreeze" | grep "$PKG" | tail -4
[[ -n "$P" ]] && echo "cgroup: $(q "cat /proc/$P/cgroup" | tr '\n' ' ')"
[[ -n "$P" ]] && echo "freezer state: $(q "cat /sys/fs/cgroup/uid_*/pid_$P/cgroup.freeze" 2>/dev/null) $(q "cat /dev/freezer/frozen/cgroup.procs" 2>/dev/null | grep -c "^$P$")"
START=$(date +%s%N)
sh_ content query --uri "content://$PKG.androidx-startup"
echo "binder call into the cached app took $(( ($(date +%s%N) - START) / 1000000 )) ms"
sleep 1
probe "P3 frozen-after-15s: pid=[$(pidof_app)] (was $P) freezeEvents=[$(q "logcat -b events -d" | grep -cE "am_freeze.*$PKG")] dumpsys=[$(q "dumpsys activity processes $PKG" | grep -ioE "frozen[^ ]*" | head -2 | tr '\n' ' ')]"
echo "--- switch off without a boot"
sh_ device_config put activity_manager_native_boot use_freezer false
sh_ settings put global cached_apps_freezer disabled
fresh; launch; sleep 4; home; sleep 15
probe "P3 after switches (no boot): freezeEvents=[$(q "logcat -b events -d" | grep -cE "am_freeze.*$PKG")] dumpsys=[$(q "dumpsys activity processes $PKG" | grep -ioE "frozen[^ ]*" | head -2 | tr '\n' ' ')]"
echo "--- P3b: the app cached behind another app (Settings in front)"
sh_ device_config put activity_manager_native_boot use_freezer true
sh_ settings delete global cached_apps_freezer
fresh; launch; sleep 4; home
sh_ am start -W -a android.settings.SETTINGS
sleep 20
P="$(pidof_app)"
q "dumpsys activity processes $PKG" | grep -iE "frozen|freez|curAdj|setAdj|adjType" | head -6
echo "oom adj: $(q "dumpsys activity o" | grep -E "$PKG" | head -2)"
q "logcat -b events -d" | grep -E "am_freeze|am_unfreeze" | grep -E "$PKG|$P" | tail -4
START=$(date +%s%N)
sh_ content query --uri "content://$PKG.androidx-startup"
echo "binder call into the cached app took $(( ($(date +%s%N) - START) / 1000000 )) ms"
sleep 2
probe "P3b cached-behind-settings: pid=[$(pidof_app)] (was $P) freezeEvents=[$(q "logcat -b events -d" | grep -E "am_freeze|am_unfreeze" | grep -cE "$PKG|$P")] dumpsys=[$(q "dumpsys activity processes $PKG" | grep -ioE "isFrozen=[a-z]+|Frozen=[a-z]+" | head -2 | tr '\n' ' ')] exit=[$(exit_info | head -3 | tr '\n' ' ')]"
echo "--- P3c: the same after use_freezer false (no boot)"
sh_ device_config put activity_manager_native_boot use_freezer false
sh_ settings put global cached_apps_freezer disabled
q "dumpsys activity" | grep -iE "use_freezer" | head -2
fresh; launch; sleep 4; home
sh_ am start -W -a android.settings.SETTINGS
sleep 20
probe "P3c after switches cached: freezeEvents=[$(q "logcat -b events -d" | grep -cE "am_freeze.*$PKG")] dumpsys=[$(q "dumpsys activity processes $PKG" | grep -ioE "isFrozen=[a-z]+|Frozen=[a-z]+" | head -2 | tr '\n' ' ')] use_freezer=[$(q "dumpsys activity" | grep -oE "use_freezer=[a-z]+" | head -1)]"
q "input keyevent KEYCODE_HOME" > /dev/null

fi
# ---------------------------------------------------------------- P3d
section "P3d the app cached behind two other apps"
fresh; launch; sleep 4; home
sh_ am start -W -a android.settings.SETTINGS
sleep 2
sh_ am start -W -a android.intent.action.DIAL
sleep 2
sh_ am start -W -a android.settings.WIFI_SETTINGS
sleep 25
P="$(pidof_app)"
echo "oom adj: $(q "dumpsys activity o" | grep -E "$PKG" | head -2)"
q "dumpsys activity processes $PKG" | grep -iE "isFrozen|earliestFreezable" | head -3
q "logcat -b events -d" | grep -E "am_freeze|am_unfreeze" | tail -4
START=$(date +%s%N)
sh_ content query --uri "content://$PKG.androidx-startup"
echo "binder call into the cached app took $(( ($(date +%s%N) - START) / 1000000 )) ms"
sleep 3
probe "P3d cached-behind-3: pid=[$(pidof_app)] (was $P) adj=[$(q "dumpsys activity o" | grep -E "$PKG" | head -1 | awk '{print $3,$4}')] freezeEvents=[$(q "logcat -b events -d" | grep -cE "am_freeze")] frozen=[$(q "dumpsys activity processes $PKG" | grep -ioE "isFrozen=[a-z]+" | head -1)] exit=[$(exit_info | head -3 | tr '\n' ' ')]"
q "input keyevent KEYCODE_HOME" > /dev/null
# ---------------------------------------------------------------- P4
section "P4 WorkManager in airplane mode"
fresh
DB="$(mktemp -d)/regions.db"
python3 - "$DB" <<'EOF'
import sqlite3, sys
c = sqlite3.connect(sys.argv[1])
c.execute("CREATE TABLE IF NOT EXISTS region (id INTEGER PRIMARY KEY AUTOINCREMENT, center_lat REAL NOT NULL, center_lon REAL NOT NULL, zoom REAL NOT NULL, width_pt REAL NOT NULL, height_pt REAL NOT NULL, south REAL NOT NULL, west REAL NOT NULL, north REAL NOT NULL, east REAL NOT NULL, added_ms INTEGER NOT NULL, tiles_total INTEGER NOT NULL, tiles_done INTEGER NOT NULL, bytes INTEGER NOT NULL, completed_ms INTEGER)")
c.execute("CREATE TABLE IF NOT EXISTS region_tile (region_id INTEGER NOT NULL, position INTEGER NOT NULL, kind TEXT NOT NULL, z INTEGER NOT NULL, x INTEGER NOT NULL, y INTEGER NOT NULL, done INTEGER NOT NULL, PRIMARY KEY (region_id, position))")
c.execute("INSERT INTO region VALUES (1, 46.6863, 7.8632, 12, 400, 850, 46.6, 7.8, 46.75, 7.95, 1784563200000, 2, 0, 0, NULL)")
c.execute("INSERT INTO region_tile VALUES (1, 0, 'map', 12, 2137, 1447, 0)")
c.execute("INSERT INTO region_tile VALUES (1, 1, 'map', 12, 2138, 1447, 0)")
c.execute("PRAGMA user_version = 1")
c.commit()
EOF
UID_="$(q "dumpsys package $PKG" | grep -oE "userId=[0-9]+" | head -1 | cut -d= -f2)"
DATA="$(q "pm path $PKG" >/dev/null; echo /data/data/$PKG)"
q "mkdir -p $DATA/no_backup" > /dev/null
a push "$DB" "/data/local/tmp/regions.db" | tail -1
sh_ "rm -f $DATA/no_backup/regions.db-wal $DATA/no_backup/regions.db-shm; cp /data/local/tmp/regions.db $DATA/no_backup/regions.db && chown -R $UID_:$UID_ $DATA/no_backup && chmod 600 $DATA/no_backup/regions.db && restorecon -R $DATA/no_backup"
launch; sleep 6
echo "--- raw dumpsys jobscheduler (registered jobs)"
q "dumpsys jobscheduler $PKG" | grep -nE "JOB|job|$PKG" | head -12
jobs
JID="$(job_id)"
echo "job id: $JID"
probe "P4 enqueued: job=[$JID] $(jobs | grep -iE "unsatisfied|ready" | head -2 | tr '\n' ' ')"
home; sleep 3
q "logcat -c" > /dev/null
jobcmd run "$JID"
sleep 3
echo "--- 3 s after run -f"; jobs; fg
q "logcat -d" | grep -iE "WM-|Worker|sunshine|SystemForeground|ForegroundService" | tail -25
probe "P4 run-f: pid=[$(pidof_app)] running=[$(q "dumpsys jobscheduler $PKG" | grep -c "Running for")] fg=[$(fg | grep -c isForeground=true)]"
sleep 8
echo "--- 11 s after run -f"; jobs; fg
probe "P4 run-f+11s: pid=[$(pidof_app)] state=[$(jobs | grep -iE "pending|running|backoff" | head -2 | tr '\n' ' ')]"
echo "--- P1 again, with the job running (foreground service?)"
TID="$(task_id)"; echo "task $TID"
if [[ -n "$TID" ]]; then
  if (( API >= 31 )); then q "am stack remove $TID"; else q "am stack remove $(stack_id)"; fi
  sleep 3
  probe "P1 with-job: pid=[$(pidof_app)] task=[$(task_id)] fg=[$(fg | grep -c isForeground=true)]"
fi
echo "--- P2 SIGKILL during the job"
q "logcat -b events -c" > /dev/null
jobcmd run "$JID"; sleep 3
kill9; sleep 3
jobs
sleep 27
echo "--- 30 s after SIGKILL during the job"; jobs
proc_starts 5
probe "P2 during-job: pid30s=[$(pidof_app)] task=[$(task_id)] jobState=[$(jobs | grep -iE "pending|running|backoff|ready" | head -2 | tr '\n' ' ')] starts=[$(proc_starts 5 | tr '\n' '|')]"
echo "--- forced run with no process"
fresh2() { q "logcat -b events -c" > /dev/null; }
fresh2
[[ -n "$(pidof_app)" ]] && kill9 && sleep 2
jobcmd run "$JID"; sleep 4
probe "P4 run-f no process: pid=[$(pidof_app)] starts=[$(proc_starts 3 | tr '\n' '|')] activities=[$(task_lines | grep -c ActivityRecord)]"
jobtimeout "$JID"; sleep 3
jobs
probe "P4 timeout: pid=[$(pidof_app)] job=[$(job_id)] state=[$(jobs | grep -iE "pending|running|backoff|ready" | head -2 | tr '\n' ' ')]"
echo "--- P7 install -r with work owed, app closed"
[[ -n "$(pidof_app)" ]] && kill9 && sleep 2
fresh2
a install -r -g "$APK" | tail -1
sleep 10
probe "P7 install-r owed: pid=[$(pidof_app)] starts=[$(proc_starts 3 | tr '\n' '|')] job=[$(job_id)]"
echo "--- force stop with work owed"
launch; sleep 5; home
sh_ am force-stop "$PKG"; sleep 2
jobs
probe "P4 force-stop: job=[$(job_id)] stopped=[$(q "dumpsys package $PKG" | grep -oE "stopped=[a-z]+" | head -1)]"

echo "--- P4b: timeout of a running forced job, job ids re-read"
fresh; launch; sleep 6; home; sleep 2
JID="$(job_id)"; echo "job id now: $JID"
q "dumpsys jobscheduler $PKG" | grep -E "JOB" | head -4
jobcmd run "$JID"; sleep 4
probe "P4b before timeout: pid=[$(pidof_app)] running=[$(q "dumpsys jobscheduler $PKG" | grep -c "Running for")]"
jobtimeout "$JID"; sleep 4
q "logcat -d" | grep -iE "WM-|onStopJob|stopReason|DownloadWorker" | tail -10
probe "P4b after timeout: pid=[$(pidof_app)] running=[$(q "dumpsys jobscheduler $PKG" | grep -c "Running for")] job=[$(job_id)] $(jobs | grep -iE "unsatisfied" | head -1)"
echo "--- P4c: forced run after SIGKILL, re-read id"
kill9; sleep 2
JID="$(job_id)"; echo "job id after kill: $JID"
q "logcat -b events -c" > /dev/null
jobcmd run "$JID"; sleep 4
probe "P4c run-f after kill: id=[$JID] pid=[$(pidof_app)] starts=[$(proc_starts 2 | tr '\n' '|')] activities=[$(task_lines | grep -c ActivityRecord)]"
if (( R3 == 0 )); then
# ---------------------------------------------------------------- P6
section "P6 reboot with a download owed"
launch; sleep 6; home
jobs
probe "P6 before reboot: job=[$(job_id)]"
T0=$(date +%s)
a reboot
a wait-for-device
until [[ "$(q getprop sys.boot_completed)" == "1" ]]; do sleep 1; [[ $(( $(date +%s) - T0 )) -gt 240 ]] && break; done
T1=$(date +%s)
echo "boot completed after $(( T1 - T0 )) s"
sleep 20
a root; sleep 3; a wait-for-device
q "logcat -b events -d" | grep -E "boot_progress_enable_screen|am_proc_start.*$PKG|sf_stop_bootanim" | head -8
q "logcat -d" | grep -iE "RescheduleReceiver|WM-" | head -8
jobs
probe "P6 after reboot (+20 s): reboot_s=[$(( T1 - T0 ))] pid=[$(pidof_app)] job=[$(job_id)] starts=[$(proc_starts 3 | tr '\n' '|')]"

fi
section "done"
