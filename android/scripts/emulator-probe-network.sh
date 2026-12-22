#!/usr/bin/env bash
# The probes N-a to N-c (and N-e) of change emulator-driver (design-stages-4-5.md 5g.6): reads, on
# an emulator that emulator.sh started, whether a network that validates by a setting and reaches
# nothing (captive_portal_mode 0 plus a reject rule in the guest) lets the platform's job scheduler
# run the delivered app's work by its own judgement. It prints PROBE lines, checks nothing and never
# fails on a finding. The reject rule is set before any network connects, so neither the app nor
# the image reaches a server (QA-6).
#
#   android/scripts/emulator-probe-network.sh <profile> <app-release.apk>
#
# Output: stdout, and android/reports/emulator/probe-network-<profile>.txt.

set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/opt/android-sdk}}"
LOG_DIR="${EMULATOR_LOG_DIR:-$ROOT/android/reports/emulator}"
SERIAL="emulator-5554"
ADB="$SDK/platform-tools/adb"
PKG="com.sunshine.app"

[[ $# -eq 2 ]] || { echo "usage: emulator-probe-network.sh <profile> <app.apk>" >&2; exit 2; }
PROFILE="$1"
APK="$2"
mkdir -p "$LOG_DIR"
exec > >(tee "$LOG_DIR/probe-network-$PROFILE.txt") 2>&1

section() { printf '\n===== %s (%s) =====\n' "$*" "$(date +%T)"; }
a() { timeout 90 "$ADB" -s "$SERIAL" "$@" < /dev/null; }
q() { a shell "$@" 2>&1 | tr -d '\r'; }
sh_() { echo "\$ $*"; q "$@"; echo "[exit ${PIPESTATUS[0]}]"; }
probe() { echo "PROBE $PROFILE $*"; }
now_ms() { date +%s%3N; }
API="$(q getprop ro.build.version.sdk)"
NS=""; (( API >= 34 )) && NS="-n androidx.work.systemjobscheduler"

pidof_app() { q "pidof $PKG" | head -1; }
kill9() { local p; p="$(pidof_app)"; [[ -n "$p" ]] && q "kill -9 $p"; echo "killed $p"; }
proc_starts() { q "logcat -b events -d" | grep -E "am_proc_start.*$PKG" | tail -${1:-5}; }
jobs() { q "dumpsys jobscheduler $PKG" | grep -E "JOB |Required constraints|Unsatisfied|Satisfied constraints|Pending|Running|Ready|backoff|Earliest|earliest" | head -14; }
job_id() { q "dumpsys jobscheduler" | grep -E "^ *JOB #?[^ ]*/[0-9]+:? .*$PKG" | grep -v "Pending" | head -1 | sed -E 's#^ *JOB \#?[^/ ]*/([0-9]+).*#\1#'; }
running() { q "dumpsys jobscheduler $PKG" | grep -c "Running for\|executing"; }
history() { q "dumpsys jobscheduler" | sed -n '/Job history/,/^ *$/p' | grep -E "$PKG|u0a" | tail -${1:-6}; }
softrun() { local id="$1"; echo "\$ cmd jobscheduler run $NS $PKG $id"; q "cmd jobscheduler run $NS $PKG $id"; }
launch() {
  local component
  component="$(q "cmd package resolve-activity --brief -c android.intent.category.LAUNCHER $PKG" | tail -1)"
  q "am start -W -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -f 0x10200000 -n $component" | grep -E "Status|TotalTime"
}
home() { q "input keyevent KEYCODE_HOME" > /dev/null; sleep 2; }
airplane() {
  local on="$1"
  if (( API >= 30 )); then q "cmd connectivity airplane-mode $([[ $on == 1 ]] && echo enable || echo disable)" > /dev/null
  else q "settings put global airplane_mode_on $on" > /dev/null; q "am broadcast -a android.intent.action.AIRPLANE_MODE --ez state $([[ $on == 1 ]] && echo true || echo false)" > /dev/null; fi
}
default_net() { q "dumpsys connectivity" | grep -E "^ *Active default network|^Active default network" | head -1; }
validated() { q "dumpsys connectivity" | grep -E "^ *NetworkAgentInfo" | grep -E "VALIDATED" | head -1; }
# Waits until the default network is validated (1) or gone (0); prints the milliseconds or "timeout".
await_net() {
  local want="$1" t0 t; t0=$(now_ms)
  while :; do
    if [[ $want == 1 ]]; then [[ -n "$(validated)" ]] && break
    else default_net | grep -qiE "none|null" && break; fi
    t=$(( $(now_ms) - t0 )); (( t > 30000 )) && { echo timeout; return; }
    sleep 0.2
  done
  echo $(( $(now_ms) - t0 ))
}
rules() { q "iptables -S OUTPUT"; q "ip6tables -S OUTPUT"; }
reject_count() { q "iptables -L OUTPUT -v -n -x" | grep -E "REJECT" | awk '{print $1}' | head -1; }
ifbytes() { q "cat /proc/net/dev" | awk -F'[: ]+' 'NR>2 && $2 != "lo" && $2 != "" {tx+=$11} END {print tx+0}'; }

section "setup (API $API)"
a root; sleep 3; a wait-for-device
API="$(q getprop ro.build.version.sdk)"
airplane 1; sleep 2
echo "default before: $(default_net)"
a install -r -g "$APK" | tail -1
q "appops set $PKG POST_NOTIFICATION allow" > /dev/null

# ---------------------------------------------------------------- N-b's rule, before any network
section "N-b the reject rule (set in airplane mode)"
for t in iptables ip6tables; do
  q "$t -I OUTPUT 1 -j REJECT" > /dev/null
  q "$t -I OUTPUT 1 -p tcp --sport 5555 -j ACCEPT" > /dev/null
  q "$t -I OUTPUT 1 -o lo -j ACCEPT" > /dev/null
done
probe "N-b adb transport: qemud=[$(q getprop ro.adb.qemud)] tcp5555_listeners=[$(q "cat /proc/net/tcp /proc/net/tcp6" | grep -ciE ":15B3 ")] sport5555_pkts=later"
rules
probe "N-b rule set: v4=[$(q "iptables -S OUTPUT" | grep -c REJECT)] v6=[$(q "ip6tables -S OUTPUT" | grep -c REJECT)] adb=[$(q echo ok)]"

# ---------------------------------------------------------------- N-a
section "N-a captive_portal_mode 0, then the network on"
sh_ settings put global captive_portal_mode 0
sh_ settings put global private_dns_mode off
q "logcat -c" > /dev/null
airplane 0
MS="$(await_net 1)"
q "dumpsys connectivity" | grep -E "^ *NetworkAgentInfo|Active default" | cut -c1-300 | head -6
q "logcat -d" | grep -iE "NetworkMonitor|captive|probe|validation" | head -15
probe "N-a first on: ms=[$MS] validated=[$( [[ -n "$(validated)" ]] && echo yes || echo no)] probes_logged=[$(q "logcat -d" | grep -ciE "PROBE_HTTP|PROBE_DNS|isCaptivePortal|probe.*http")] disabled_line=[$(q "logcat -d" | grep -iE "Validation disabled|captive portal check disabled" | head -1 | cut -c1-120)]"
ONLY="${ONLY:-}"
ONS=""; OFFS=""
[[ "$ONLY" == nc ]] || for i in 1 2 3 4 5 6 7 8 9 10; do
  airplane 1; OFFS="$OFFS $(await_net 0)"
  airplane 0; ONS="$ONS $(await_net 1)"
done
probe "N-a 10 switches: off_ms=[$OFFS] on_ms=[$ONS]"

# ---------------------------------------------------------------- N-b
section "N-b nothing leaves the guest"
echo "rules after 20 switches:"; rules
B0="$(ifbytes)"; R0="$(reject_count)"
sh_ "toybox nc -w 3 1.1.1.1 443 < /dev/null"
sh_ "ping -c 1 -W 2 8.8.8.8"
[[ "$ONLY" == nc ]] || sleep 120
B1="$(ifbytes)"; R1="$(reject_count)"
q "dumpsys location" | grep -iE "provider|fused|gps|network" | head -8
probe "N-b after 2 min online: tx_bytes=[$B0 -> $B1] rejected_pkts=[$R0 -> $R1] rule_v4=[$(q "iptables -S OUTPUT" | grep -c REJECT)] adb=[$(q echo ok)] validated=[$( [[ -n "$(validated)" ]] && echo yes || echo no)]"
q "logcat -d" | grep -iE "NetworkMonitor|data stall|partial|NO_INTERNET|unvalidated" | tail -6
probe "N-b validated after 2 min: [$(validated | cut -c1-160)]"

# ---------------------------------------------------------------- N-c
section "N-c the job by the platform's own judgement"
q "am force-stop $PKG" > /dev/null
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
DATA="/data/data/$PKG"
q "mkdir -p $DATA/no_backup" > /dev/null
a push "$DB" "/data/local/tmp/regions.db" | tail -1
q "rm -f $DATA/no_backup/regions.db-wal $DATA/no_backup/regions.db-shm; cp /data/local/tmp/regions.db $DATA/no_backup/regions.db && chown -R $UID_:$UID_ $DATA/no_backup && chmod 600 $DATA/no_backup/regions.db && restorecon -R $DATA/no_backup" > /dev/null
q "logcat -c" > /dev/null; q "logcat -b events -c" > /dev/null
echo "network: $(validated | cut -c1-100)"
launch; sleep 8
echo "--- the app's lines of dumpsys jobscheduler"; q "dumpsys jobscheduler" | grep -nE "$PKG" | head -12
jobs
q "logcat -d" | grep -iE "WM-|DownloadWorker|SystemForeground" | tail -12
probe "N-c1 online launch: job=[$(job_id)] running=[$(running)] history=[$(history 4 | tr '\n' '|')]"
home; sleep 5
probe "N-c1 +5s background: running=[$(running)] jobs=[$(jobs | grep -iE "unsatisfied|ready|backoff|earliest" | head -3 | tr '\n' ' ')]"

echo "--- N-c2 SIGKILL during the job, then the soft run inside the backoff"
JID="$(job_id)"
if [[ "$(running)" == "0" ]]; then softrun "$JID"; sleep 3; fi
probe "N-c2 before kill: running=[$(running)] pid=[$(pidof_app)]"
q "logcat -b events -c" > /dev/null
kill9; sleep 3
jobs
JID="$(job_id)"
probe "N-c2 after kill: job=[$JID] pid=[$(pidof_app)] jobs=[$(jobs | grep -iE "unsatisfied|ready|backoff|earliest" | head -3 | tr '\n' ' ')]"
OUT="$(softrun "$JID")"; sleep 4
probe "N-c2 soft run in backoff: answer=[$(echo "$OUT" | tail -1)] pid=[$(pidof_app)] starts=[$(proc_starts 2 | tr '\n' '|')] running=[$(running)]"
sleep 20
probe "N-c2 +20s: pid=[$(pidof_app)] running=[$(running)] history=[$(history 4 | tr '\n' '|')]"

echo "--- N-c3 airplane mode: the soft run's answer, and the stop of a running job"
JID="$(job_id)"
[[ "$(running)" == "0" ]] && { softrun "$JID" > /dev/null; sleep 3; }
probe "N-c3 before airplane: running=[$(running)]"
q "logcat -c" > /dev/null
T0=$(now_ms); airplane 1
for i in $(seq 1 50); do [[ "$(running)" == "0" ]] && break; sleep 0.2; done
probe "N-c3 stop after airplane: ms=[$(( $(now_ms) - T0 ))] running=[$(running)] stops=[$(q "logcat -d" | grep -iE "onStopJob|interrupted|stopReason|reason: ?[0-9]|Stopping" | head -3 | cut -c1-160 | tr '\n' '|')]"
JID="$(job_id)"
OUT="$(softrun "$JID")"; sleep 2
probe "N-c3 soft run in airplane mode: answer=[$(echo "$OUT" | tail -1)] running=[$(running)]"
airplane 0; MS="$(await_net 1)"
sleep 3
probe "N-c3 network back: ms=[$MS] running=[$(running)] jobs=[$(jobs | grep -iE "unsatisfied|ready|backoff|earliest" | head -3 | tr '\n' ' ')]"

echo "--- N-c4 the standby bucket and the quota"
probe "N-c4 bucket: [$(q "am get-standby-bucket $PKG")] charging=[$(q "dumpsys battery" | grep -E "AC powered|status" | tr -d ' ' | tr '\n' ' ')]"

# ---------------------------------------------------------------- N-e
section "N-e exit records after the runs"
if (( API >= 30 )); then q "dumpsys activity exit-info $PKG" | grep -E "reason=|description=|status=" | head -12; fi
probe "N-e trims: [$(q "logcat -b events -d" | grep -E "am_kill.*$PKG" | head -3 | tr '\n' '|')]"
probe "N-b final: tx_bytes_total=[$(ifbytes)] rejected_pkts=[$(reject_count)] sport5555_pkts=[$(q "iptables -L OUTPUT -v -n -x" | grep -E "spt:5555" | awk '{print $1}')]"
section "done"
