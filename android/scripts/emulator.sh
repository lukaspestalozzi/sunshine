#!/usr/bin/env bash
# The emulator of a profile (design D6.3): the same here and in CI (the jobs android-emulator,
# android-devices, android-timing), where CI adds only KVM's udev rule and a
# cache of the system image.
#
#   android/scripts/emulator.sh [--dry-run] <profile>          prepare, start headless, wait, set up
#   android/scripts/emulator.sh [--dry-run] prepare <profile>  the system image and the AVD only
#   android/scripts/emulator.sh [--dry-run] stop               stop the emulator that runs
#   android/scripts/emulator.sh cache <profile> [<profile> …] the system images' cache for CI, as
#                                                              lines of $GITHUB_OUTPUT: key, path
#
# The profiles are android/scripts/emulator-images.json's: the image, its pinned revision, the API
# level, the screen and the RAM. `prepare` installs what is missing with sdkmanager (the emulator,
# platform-tools, the image; through $HTTPS_PROXY when it is set), prints the image's and the
# emulator's revisions (a notice in GitHub Actions: the pins to write into emulator-images.json
# after the first run) and fails when a revision is pinned and the installed one differs; then it
# creates the AVD `sunshine-<profile>` with avdmanager, with the profile's display, density and
# RAM. `<profile>` also starts it on port 5554 (adb serial emulator-5554) with KVM, without a
# window, audio, boot animation or snapshot, in the time zone Europe/Zurich; returns once
# sys.boot_completed is 1 and the package manager answers (at most $BOOT_TIMEOUT s, 600 by
# default), and sets the device up: provisioned, no setup wizard, no lock screen, the screen on,
# no verification of installs, no crash dialogs, the 24-hour clock, a log of 16 MB. On Android 10 it
# restarts the platform's runtime once before that (restart_runtime). The animation
# scales stay 1: the app's motions run on Compose's test clock. An emulator of the same profile
# that runs already is reused; another one is an error. The emulator's output goes to
# android/reports/emulator/emulator-<profile>.log.
#
# Needs: the Android SDK (ANDROID_HOME, else ANDROID_SDK_ROOT, else /opt/android-sdk) with its
# command-line tools, Node (to read the profiles), and KVM (/dev/kvm readable and writable; $KVM_DEVICE
# names another path) to start. --dry-run prints every command instead of running it.
# Exit codes: 0 done; 1 failed (the reason, and for a boot the log's tail, on stderr); 2 a usage error.

set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
CONFIG="${EMULATOR_IMAGES:-$HERE/emulator-images.json}"
LOG_DIR="${EMULATOR_LOG_DIR:-$ROOT/android/reports/emulator}"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/opt/android-sdk}}"
AVD_HOME="${ANDROID_AVD_HOME:-${ANDROID_USER_HOME:-$HOME/.android}/avd}"
KVM="${KVM_DEVICE:-/dev/kvm}"
BOOT_TIMEOUT="${BOOT_TIMEOUT:-600}"
PORT=5554
SERIAL="emulator-$PORT"
DRY_RUN=0

usage() {
  echo "usage: android/scripts/emulator.sh [--dry-run] <profile> | prepare <profile> | stop | cache <profile> [<profile> ...]" >&2
  exit 2
}

fail() {
  echo "emulator.sh: $*" >&2
  exit 1
}

# Prints a command, quoted, and runs it unless this is a dry run.
run() {
  echo "\$ $(printf '%q ' "$@")"
  if [[ $DRY_RUN -eq 0 ]]; then "$@"; fi
}

notice() {
  if [[ "${GITHUB_ACTIONS:-}" == "true" ]]; then echo "::notice title=$1::$2"; else echo "$1: $2"; fi
}

# The profile's values as shell variables (P_IMAGE, P_REVISION, P_API, P_WIDTH, P_HEIGHT, P_DPI,
# P_RAM, EMULATOR_PIN); node checks each against a plain pattern before it is printed.
read_profile() {
  local profile="$1" text
  # shellcheck disable=SC2016 # JavaScript, not the shell's: node reads it as it stands
  text="$(node -e '
    const fs = require("node:fs");
    const [file, name] = process.argv.slice(1);
    const c = JSON.parse(fs.readFileSync(file, "utf8"));
    const p = c.profiles[name];
    if (!p) { console.error(`no profile "${name}" in ${file}: ${Object.keys(c.profiles).join(", ")}`); process.exit(2); }
    const values = {
      P_IMAGE: p.image, P_REVISION: p.revision ?? "", P_API: p.api, P_WIDTH: p.screen.widthPx,
      P_HEIGHT: p.screen.heightPx, P_DPI: p.screen.dpi, P_RAM: p.ramMb, EMULATOR_PIN: c.emulator?.revision ?? "",
    };
    for (const [k, v] of Object.entries(values)) {
      if (!/^[A-Za-z0-9_.;-]*$/.test(String(v))) { console.error(`${file}: ${name}: the value of ${k} is not plain: ${v}`); process.exit(2); }
      console.log(`${k}=${v}`);
    }' "$CONFIG" "$profile")" || exit 2
  local line
  while IFS= read -r line; do
    printf -v "${line%%=*}" '%s' "${line#*=}"
  done <<<"$text"
  # system-images;android-37.0;google_apis;x86_64 -> system-images/android-37.0/google_apis/x86_64
  P_IMAGE_DIR="$SDK/${P_IMAGE//;//}"
  AVD="sunshine-$profile"
}

tool() {
  local name="$1" dir
  for dir in "$SDK/cmdline-tools/latest/bin" "$SDK"/cmdline-tools/*/bin; do
    if [[ -x "$dir/$name" ]]; then
      echo "$dir/$name"
      return
    fi
  done
  if [[ $DRY_RUN -eq 1 ]]; then echo "$name"; else fail "no $name under $SDK/cmdline-tools/*/bin: install the SDK's command-line tools"; fi
}

adb_bin() {
  if [[ -n "${ADB:-}" ]]; then echo "$ADB"; elif [[ -x "$SDK/platform-tools/adb" ]]; then echo "$SDK/platform-tools/adb"; else echo adb; fi
}

proxy_flags() {
  local proxy="${HTTPS_PROXY:-${https_proxy:-}}" hostport host port
  [[ -n "$proxy" ]] || return 0
  hostport="${proxy#*://}"
  hostport="${hostport##*@}"
  hostport="${hostport%%/*}"
  host="${hostport%:*}"
  port="${hostport##*:}"
  [[ "$port" != "$hostport" ]] || port=80
  echo "--proxy=http --proxy_host=$host --proxy_port=$port"
}

revision_of() {
  local file="$1/source.properties"
  if [[ -f "$file" ]]; then sed -n 's/^Pkg\.Revision=//p' "$file" | tr -d '\r'; else echo "unknown"; fi
}

prepare() {
  local sdkmanager avdmanager missing=()
  [[ -x "$SDK/emulator/emulator" ]] || missing+=("emulator")
  [[ -x "$SDK/platform-tools/adb" ]] || missing+=("platform-tools")
  [[ -d "$P_IMAGE_DIR" ]] || missing+=("$P_IMAGE")
  if [[ ${#missing[@]} -gt 0 ]]; then
    sdkmanager="$(tool sdkmanager)"
    # shellcheck disable=SC2046 # the proxy's flags are words of their own
    echo "\$ yes | $sdkmanager $(proxy_flags) --install $(printf '%q ' "${missing[@]}")"
    if [[ $DRY_RUN -eq 0 ]]; then
      # shellcheck disable=SC2046
      # `yes` ends by SIGPIPE when sdkmanager ends: the group keeps that from failing the pipe.
      if ! { yes || true; } | "$sdkmanager" $(proxy_flags) --install "${missing[@]}"; then
        echo "emulator.sh: sdkmanager could not install ${missing[*]}; the images it offers for API $P_API:" >&2
        # shellcheck disable=SC2046
        "$sdkmanager" $(proxy_flags) --list 2>/dev/null | grep -E "system-images;android-${P_API}[.;]" >&2 || true
        exit 1
      fi
    fi
  fi
  local image_revision emulator_revision
  image_revision="$(revision_of "$P_IMAGE_DIR")"
  emulator_revision="$(revision_of "$SDK/emulator")"
  notice "emulator image" "$P_IMAGE revision $image_revision (pinned: ${P_REVISION:-none})"
  notice "emulator" "revision $emulator_revision (pinned: ${EMULATOR_PIN:-none})"
  if [[ $DRY_RUN -eq 0 && -n "$P_REVISION" && "$P_REVISION" != "$image_revision" ]]; then
    fail "$P_IMAGE is revision $image_revision, emulator-images.json pins $P_REVISION: check the new image, then change the pin"
  fi
  if [[ $DRY_RUN -eq 0 && -n "$EMULATOR_PIN" && "$EMULATOR_PIN" != "$emulator_revision" ]]; then
    fail "the emulator is revision $emulator_revision, emulator-images.json pins $EMULATOR_PIN: check the new emulator, then change the pin"
  fi
  avdmanager="$(tool avdmanager)"
  echo "\$ echo no | $avdmanager create avd --force --name $AVD --package '$P_IMAGE'"
  if [[ $DRY_RUN -eq 0 ]]; then
    mkdir -p "$AVD_HOME"
    echo no | ANDROID_AVD_HOME="$AVD_HOME" "$avdmanager" create avd --force --name "$AVD" --package "$P_IMAGE" >/dev/null
  fi
  local config="$AVD_HOME/$AVD.avd/config.ini"
  local settings=(
    "hw.lcd.width=$P_WIDTH" "hw.lcd.height=$P_HEIGHT" "hw.lcd.density=$P_DPI" "hw.ramSize=$P_RAM"
    "disk.dataPartition.size=6G" "hw.gpu.enabled=yes" "hw.gpu.mode=swiftshader_indirect" "hw.keyboard=yes"
    "hw.mainKeys=no" "hw.camera.back=none" "hw.camera.front=none" "hw.audioInput=no" "hw.audioOutput=no"
    "hw.initialOrientation=portrait" "showDeviceFrame=no" "fastboot.forceColdBoot=yes"
  )
  echo "\$ (set in $config) ${settings[*]}"
  if [[ $DRY_RUN -eq 0 ]]; then
    [[ -f "$config" ]] || fail "avdmanager made no $config"
    local kv key
    for kv in "${settings[@]}"; do
      key="${kv%%=*}"
      grep -v "^${key//./\\.}[ ]*=" "$config" >"$config.new" || true
      mv "$config.new" "$config"
      echo "$kv" >>"$config"
    done
  fi
}

running_avd() {
  local adb="$1"
  grep -q "^${SERIAL}[[:space:]]" <<<"$("$adb" devices 2>/dev/null)" || return 1
  local name
  name="$("$adb" -s "$SERIAL" emu avd name 2>/dev/null)" || true
  name="${name%%$'\n'*}"
  echo "${name%$'\r'}"
}

boot_failed() {
  local log="$1"
  echo "emulator.sh: $2; the last lines of $log:" >&2
  tail -n 40 "$log" >&2 || true
  exit 1
}

start() {
  local profile="$1" adb log pid_file pid started name
  adb="$(adb_bin)"
  log="$LOG_DIR/emulator-$profile.log"
  pid_file="$LOG_DIR/emulator.pid"
  if [[ $DRY_RUN -eq 0 ]]; then
    if name="$(running_avd "$adb")"; then
      [[ "$name" == "$AVD" ]] || fail "the emulator $SERIAL runs ${name:-another AVD}, not $AVD: stop it first (android/scripts/emulator.sh stop)"
      echo "emulator.sh: $AVD runs already on $SERIAL"
      wait_and_setup "$adb" "$log" "" "$(date +%s)"
      return
    fi
    [[ -r "$KVM" && -w "$KVM" ]] || fail "no KVM ($KVM is not readable and writable): the emulator needs hardware acceleration; on GitHub's runners the job adds the udev rule of KVM first"
  fi
  prepare
  run mkdir -p "$LOG_DIR"
  # -feature -GLAsyncSwap: with it, the guest's graphics hand their fences to the kernel driver
  # goldfish_sync, whose queue holds 32 commands; the 33rd is written over the queue's own lock, a
  # processor then waits for it for ever, and the boot never completes (1 of 146 restarts on CI).
  # -show-kernel: the guest's kernel log, in the emulator's log, names the cause of such a hang.
  # Both: design-stages-4-5.md 5o.14 of the change emulator-driver.
  local cmd=("$SDK/emulator/emulator" -avd "$AVD" -port "$PORT" -no-window -no-audio -no-boot-anim -no-snapshot
    -gpu swiftshader_indirect -camera-back none -camera-front none -timezone Europe/Zurich -accel on -memory "$P_RAM"
    -feature -GLAsyncSwap -show-kernel)
  echo "\$ $(printf '%q ' "${cmd[@]}")> $log 2>&1 &"
  started="$(date +%s)"
  if [[ $DRY_RUN -eq 1 ]]; then
    wait_and_setup "$adb" "$log" "" "$started"
    return
  fi
  ANDROID_AVD_HOME="$AVD_HOME" nohup "${cmd[@]}" >"$log" 2>&1 </dev/null &
  pid=$!
  echo "$pid" >"$pid_file"
  echo "emulator.sh: $AVD started, pid $pid, log $log"
  wait_and_setup "$adb" "$log" "$pid" "$started"
}

# Android 10's image gives the platform's runtime its heap limit too late now and then: init starts
# the zygote (`zygote-start`) before it sets `dalvik.vm.heapsize` (`on boot`, init.ranchu.rc), and a
# zygote that reads no limit takes 16 MB for every app (AndroidRuntime.cpp). In CI run 51009559873 all
# scenarios of the profile failed so. The property stands once the device has booted, so the runtime
# is restarted then, and its zygote reads it. The zygote's heap is printed before and after.
restart_runtime() {
  local adb="$1" log="$2" pid="$3" deadline="$4" restarted
  local heap="grep -m1 'dalvik-main space' /proc/\$(pidof zygote64)/maps"
  local restart="stop && setprop sys.boot_completed 0 && start"
  echo "\$ $adb -s $SERIAL root; $adb -s $SERIAL shell \"$restart\"  # Android 10: the heap limit"
  [[ $DRY_RUN -eq 0 ]] || return 0
  restarted="$(date +%s)"
  "$adb" -s "$SERIAL" root >/dev/null
  "$adb" -s "$SERIAL" wait-for-device
  echo "emulator.sh: dalvik.vm.heapsize $("$adb" -s "$SERIAL" shell getprop dalvik.vm.heapsize | tr -d '\r'), the zygote's heap: $("$adb" -s "$SERIAL" shell "$heap" | tr -d '\r')"
  "$adb" -s "$SERIAL" shell "$restart" || boot_failed "$log" "the platform's runtime could not be restarted"
  wait_booted "$adb" "$log" "$pid" "$deadline"
  echo "emulator.sh: the runtime restarted in $(($(date +%s) - restarted)) s, the zygote's heap: $("$adb" -s "$SERIAL" shell "$heap" | tr -d '\r')"
}

# Waits until the platform has booted and its package manager answers.
wait_booted() {
  local adb="$1" log="$2" pid="$3" deadline="$4"
  until [[ "$("$adb" -s "$SERIAL" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" == "1" ]] &&
    grep -q '^package:' <<<"$("$adb" -s "$SERIAL" shell pm path android 2>/dev/null)"; do
    [[ -z "$pid" ]] || kill -0 "$pid" 2>/dev/null || boot_failed "$log" "the emulator ended during its boot"
    (($(date +%s) < deadline)) || boot_failed "$log" "$SERIAL did not boot within $BOOT_TIMEOUT s"
    sleep 2
  done
}

wait_and_setup() {
  local adb="$1" log="$2" pid="$3" started="$4" deadline booted
  if [[ $DRY_RUN -eq 1 ]]; then
    echo "\$ $adb -s $SERIAL wait-for-device; until [ \"\$($adb -s $SERIAL shell getprop sys.boot_completed)\" = 1 ] && $adb -s $SERIAL shell pm path android; do sleep 2; done  # at most $BOOT_TIMEOUT s"
  else
    deadline=$((started + BOOT_TIMEOUT))
    until grep -q device <<<"$("$adb" -s "$SERIAL" get-state 2>/dev/null)"; do
      [[ -z "$pid" ]] || kill -0 "$pid" 2>/dev/null || boot_failed "$log" "the emulator ended before adb saw it"
      (($(date +%s) < deadline)) || boot_failed "$log" "adb did not see $SERIAL within $BOOT_TIMEOUT s"
      sleep 2
    done
    wait_booted "$adb" "$log" "$pid" "$deadline"
    booted=$(($(date +%s) - started))
    echo "emulator.sh: $AVD booted in $booted s"
  fi
  # A running emulator that is used again (no pid) has had its restart.
  if [[ "$P_API" -eq 29 && ($DRY_RUN -eq 1 || -n "$pid") ]]; then restart_runtime "$adb" "$log" "$pid" "${deadline:-0}"; fi
  local setup=(
    "settings put global device_provisioned 1"
    "settings put secure user_setup_complete 1"
    "settings put global verifier_verify_adb_installs 0"
    "settings put global package_verifier_enable 0"
    "settings put global hide_error_dialogs 1"
    "settings put secure immersive_mode_confirmations confirmed"
    "settings put system screen_off_timeout 2147483647"
    "settings put system time_12_24 24"
    "settings put system font_scale 1.0"
    "svc power stayon true"
    "locksettings set-disabled true"
    "input keyevent KEYCODE_WAKEUP"
    "wm dismiss-keyguard"
    "logcat -G 16M"
  )
  local joined="" c
  for c in "${setup[@]}"; do joined+="{ $c; } >/dev/null 2>&1 || echo 'setup failed: $c'; "; done
  echo "\$ $adb -s $SERIAL shell \"$joined\""
  if [[ $DRY_RUN -eq 0 ]]; then
    "$adb" -s "$SERIAL" shell "$joined" | sed 's/^/emulator.sh: /' >&2 || true
    echo "emulator.sh: $SERIAL: Android $("$adb" -s "$SERIAL" shell getprop ro.build.version.release | tr -d '\r') (API $("$adb" -s "$SERIAL" shell getprop ro.build.version.sdk | tr -d '\r')), $("$adb" -s "$SERIAL" shell wm size | tr -d '\r' | tr '\n' ' ')$("$adb" -s "$SERIAL" shell wm density | tr -d '\r' | tr '\n' ' ')"
    echo "emulator.sh: build $("$adb" -s "$SERIAL" shell getprop ro.build.fingerprint | tr -d '\r')"
  fi
}

stop() {
  local adb pid_file pid i
  adb="$(adb_bin)"
  pid_file="$LOG_DIR/emulator.pid"
  run "$adb" -s "$SERIAL" emu kill || true
  [[ $DRY_RUN -eq 0 ]] || return 0
  if [[ -f "$pid_file" ]]; then
    pid="$(cat "$pid_file")"
    for ((i = 0; i < 60; i++)); do
      kill -0 "$pid" 2>/dev/null || break
      sleep 1
    done
    if kill -0 "$pid" 2>/dev/null; then
      echo "emulator.sh: the emulator (pid $pid) did not end within 60 s: killed" >&2
      kill -9 "$pid" 2>/dev/null || true
    fi
    rm -f "$pid_file"
  fi
  # adb lists an ended emulator for a few seconds more; a start in that time took it for a running
  # one of another AVD (emulator round 1). Wait until adb no longer lists it.
  for ((i = 0; i < 30; i++)); do
    grep -q "^${SERIAL}[[:space:]]" <<<"$("$adb" devices 2>/dev/null)" || break
    sleep 1
  done
  echo "emulator.sh: stopped"
}

main() {
  if [[ "${1:-}" == "--dry-run" ]]; then
    DRY_RUN=1
    shift
  fi
  case "${1:-}" in
  "" | -*) usage ;;
  stop)
    [[ $# -eq 1 ]] || usage
    stop
    ;;
  prepare)
    [[ $# -eq 2 ]] || usage
    read_profile "$2"
    prepare
    ;;
  cache)
    # The key names each image with its pinned revision (or `unpinned`); the runner's emulator is
    # not cached.
    [[ $# -ge 2 ]] || usage
    shift
    local key="emulator-images" paths="" profile
    for profile in "$@"; do
      read_profile "$profile"
      key+="_${P_IMAGE//;/-}-${P_REVISION:-unpinned}"
      paths+="$P_IMAGE_DIR"$'\n'
    done
    echo "key=$key"
    printf 'path<<SUNSHINE_PATHS\n%sSUNSHINE_PATHS\n' "$paths"
    ;;
  *)
    [[ $# -eq 1 ]] || usage
    read_profile "$1"
    start "$1"
    ;;
  esac
}

main "$@"
