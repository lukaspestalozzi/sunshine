#!/usr/bin/env bash
# The emulator probe (change `emulator-probe`): reads, on an emulator that emulator.sh started, what
# the harness's changes need to know about the platform, and prints it. It checks nothing and never
# fails on a finding: every probe prints its command, its output and its exit code. No CI job runs
# it; run it again after a new system image or emulator, by hand or in a temporary job, and compare
# with the findings in openspec/changes/archive/2026-12-22-emulator-probe/design.md.
#
#   android/scripts/emulator-probe.sh <profile>
#
# Probes, in this order (the reboot last, since it restarts the device):
#   1. sensors: the host's sensor mask in the emulator's log, the sensors that the guest lists
#      (a heading sensor is type 42, android.sensor.heading), `adb emu sensor status`, and whether
#      `adb emu sensor set orientation` and `adb emu rotate` reach the guest's orientation sensor;
#   2. location: whether `cmd location providers add-test-provider` exists, whether a position it
#      sets reaches the platform with its accuracy and elapsed-realtime stamp, and which package
#      the platform records as the test provider's identity;
#   3. the emulator's controls from the guest: the gRPC discovery file on the host, and whether the
#      guest reaches 10.0.2.2 on the console port, on the gRPC port and over `adb reverse`;
#   4. the network: the default network's capabilities, then with the probe URLs pointed at a
#      closed port, mobile data off and Wi-Fi switched off and on, the Wi-Fi network's
#      capabilities every 3 s for 90 s (real seconds), then put back;
#   5. a reboot: seconds from `adb reboot` to sys.boot_completed.
#
# Output: stdout, and android/reports/emulator/probe-<profile>.txt. Exit codes: 0 done; 2 a usage
# error.

set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/opt/android-sdk}}"
LOG_DIR="${EMULATOR_LOG_DIR:-$ROOT/android/reports/emulator}"
SERIAL="emulator-5554"
ADB="$SDK/platform-tools/adb"

[[ $# -eq 1 ]] || { echo "usage: android/scripts/emulator-probe.sh <profile>" >&2; exit 2; }
PROFILE="$1"
[[ "$PROFILE" =~ ^[a-z0-9-]+$ ]] || { echo "emulator-probe.sh: bad profile name" >&2; exit 2; }
mkdir -p "$LOG_DIR"
OUT="$LOG_DIR/probe-$PROFILE.txt"
exec > >(tee "$OUT") 2>&1

section() { printf '\n===== %s =====\n' "$*"; }
# Runs a command with a time limit, prints it, its output and its exit code.
probe() {
  echo "\$ $*"
  timeout 60 "$@"
  echo "[exit $?]"
}
sh_() { probe "$ADB" -s "$SERIAL" shell "$@"; }
emu() { probe "$ADB" -s "$SERIAL" emu "$@"; }

section "device"
sh_ getprop ro.build.version.sdk
sh_ getprop ro.build.fingerprint
probe grep -m 1 "emulator version" "$LOG_DIR/emulator-$PROFILE.log"

section "1 sensors"
probe grep -i -m 5 "sensor" "$LOG_DIR/emulator-$PROFILE.log"
sh_ "logcat -d | grep -i -m 10 'sensors mask\|multihal\|goldfish.*sensor'"
sh_ "dumpsys sensorservice | sed -n '1,/^$/p' | head -80"
sh_ "dumpsys sensorservice | grep -i -c 'android.sensor.heading'"
emu sensor status
emu sensor get orientation
emu sensor get magnetic-field
emu sensor get acceleration
emu sensor set orientation 90:0:0
sleep 3
emu sensor get orientation
sh_ "dumpsys sensorservice | grep -i -A3 'orientation\|rotation_vector\|heading' | grep -i 'last\|event\|value' | head -20"
emu sensor set orientation 0:0:0

section "2 location"
sh_ "cmd location help 2>&1 | head -60"
sh_ "cmd location providers help 2>&1 | head -60"
sh_ appops get com.android.shell android:mock_location
sh_ appops set com.android.shell android:mock_location allow
sh_ appops set --uid 2000 android:mock_location allow
sh_ appops get com.android.shell android:mock_location
sh_ cmd location providers add-test-provider gps
sh_ cmd location providers set-test-provider-enabled gps true
sh_ cmd location providers set-test-provider-location gps --location 46.6863,7.8632 --accuracy 25
sh_ cmd location providers set-test-provider-location gps --location 46.6,7.9 --accuracy 12 --time 1700000000000
sh_ "dumpsys location | grep -i -B2 -A12 'gps provider' | head -60"
sh_ "dumpsys location | grep -i -m 10 'mock\|test provider\|isProviderPackage\|extra location'"
sleep 2
sh_ "dumpsys location | grep -i -m 20 'test\|gps provider\|last location\|identity\|packageName'"
sh_ cmd location providers remove-test-provider gps

section "3 the emulator's controls from the guest"
probe sh -c "ls -la \"\$HOME/.android/avd/running\" \"\${XDG_RUNTIME_DIR:-/nonexistent}/avd/running\" 2>&1; cat \"\$HOME\"/.android/avd/running/*.ini \"\${XDG_RUNTIME_DIR:-/nonexistent}\"/avd/running/*.ini 2>/dev/null | grep -v -i token"
probe sh -c "ss -ltnp 2>/dev/null | grep -i 'emulator\|qemu' || netstat -ltnp 2>/dev/null | grep -i 'emulator\|qemu'"
sh_ "type nc toybox 2>&1; toybox --help 2>&1 | head -3"
sh_ "echo help | toybox nc -w 3 10.0.2.2 5554 2>&1 | head -5; echo rc=\$?"
if [[ -r "$HOME/.emulator_console_auth_token" ]]; then
  echo "console token on the host: $(wc -c <"$HOME/.emulator_console_auth_token") bytes"
  token="$(cat "$HOME/.emulator_console_auth_token")"
  echo "\$ adb shell printf 'auth <token>\nsensor set orientation 45:0:0\nsensor get orientation\nquit\n' | nc 10.0.2.2 5554"
  "$ADB" -s "$SERIAL" shell "printf 'auth $token\nsensor set orientation 45:0:0\nsensor get orientation\nquit\n' | toybox nc -w 3 10.0.2.2 5554" 2>&1 | grep -v -i token | head -20
  emu sensor get orientation
  emu sensor set orientation 0:0:0
else
  echo "no console token file on the host"
fi
sh_ "echo | toybox nc -w 3 10.0.2.2 8554 2>&1 | head -c 200; echo rc=\$?"
sh_ "echo | toybox nc -w 3 10.0.2.2 5555 2>&1 | head -c 200; echo rc=\$?"
# A host listener behind adb reverse answers one line.
( printf 'hello-from-host\n' | timeout 20 nc -l -p 7777 -q 1 >/dev/null 2>&1 || timeout 20 sh -c "printf 'hello-from-host\n' | nc -l 7777" >/dev/null 2>&1 ) &
listener=$!
sleep 1
probe "$ADB" -s "$SERIAL" reverse tcp:7777 tcp:7777
sh_ "toybox nc -w 3 127.0.0.1 7777 </dev/null 2>&1 | head -3; echo rc=\$?"
sh_ "toybox nc -w 3 localhost 7777 </dev/null 2>&1 | head -3; echo rc=\$?"
probe "$ADB" -s "$SERIAL" reverse --list
probe "$ADB" -s "$SERIAL" reverse --remove tcp:7777
kill "$listener" 2>/dev/null; wait "$listener" 2>/dev/null

section "4 the network"
sh_ "cmd connectivity help 2>&1 | head -80"
sh_ "dumpsys connectivity | grep -m 5 -i 'Active default network\|NetworkAgentInfo{' "
sh_ "dumpsys connectivity | grep -m 5 -o 'Capabilities: [^]]*'"
sh_ settings get global captive_portal_http_url
sh_ settings get global captive_portal_https_url
sh_ settings get global captive_portal_mode
sh_ settings put global captive_portal_http_url http://10.0.2.2:9/
sh_ settings put global captive_portal_https_url https://10.0.2.2:9/
sh_ settings put global captive_portal_fallback_url http://10.0.2.2:9/
sh_ settings put global captive_portal_other_fallback_urls http://10.0.2.2:9/
netid="$("$ADB" -s "$SERIAL" shell "dumpsys connectivity | grep -m 1 -o 'Active default network: [0-9]*' | grep -o '[0-9]*$'" | tr -d '\r')"
echo "default network: ${netid:-none}"
sh_ cmd connectivity reevaluate "${netid:-100}"
sh_ "cmd network_stack help 2>&1 | head -60"
sh_ "device_config list connectivity 2>&1 | head -40"
sh_ svc data disable
sh_ svc wifi disable
sleep 3
sh_ svc wifi enable
# The Wi-Fi network's capabilities every 3 s for 90 s, as it comes back with the probes pointed
# at a closed port.
start=$(date +%s)
for _ in $(seq 1 30); do
  caps="$("$ADB" -s "$SERIAL" shell "dumpsys connectivity 2>/dev/null | grep -m 1 -o 'Capabilities: [^]]*WifiNetworkAgentSpecifier'" | tr -d '\r' | cut -c1-200)"
  echo "+$(( $(date +%s) - start )) s: ${caps:-no Wi-Fi network}"
  sleep 3
done
sh_ "dumpsys connectivity 2>/dev/null | grep -i -m 10 'captive\|partial\|probe\|evaluat'"
sh_ "dumpsys connectivity | grep -m 5 -o 'Capabilities: [^]]*'"
sh_ settings delete global captive_portal_http_url
sh_ settings delete global captive_portal_https_url
sh_ settings delete global captive_portal_fallback_url
sh_ settings delete global captive_portal_other_fallback_urls
sh_ cmd connectivity reevaluate "${netid:-100}"
sh_ svc data enable

section "6 a heading sensor and sensor data injection"
probe grep -n -i -B2 -A6 "heading" "$SDK/emulator/lib/hardware-properties.ini"
sh_ "dumpsys sensorservice | grep -i -m 5 'mode\|injection'"
sh_ dumpsys sensorservice data_injection com.sunshine.app
sh_ "dumpsys sensorservice | grep -i -m 5 'mode\|injection'"
sh_ dumpsys sensorservice enable
sh_ "dumpsys sensorservice | grep -i -m 5 'mode\|injection'"

section "5 a reboot"
start=$(date +%s)
probe "$ADB" -s "$SERIAL" reboot
probe "$ADB" -s "$SERIAL" wait-for-device
until [[ "$("$ADB" -s "$SERIAL" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" == 1 ]]; do
  if (( $(date +%s) - start > 300 )); then echo "no boot after 300 s"; break; fi
  sleep 2
done
echo "reboot to sys.boot_completed: $(( $(date +%s) - start )) s"

echo
echo "emulator-probe.sh: done, $OUT"
exit 0
