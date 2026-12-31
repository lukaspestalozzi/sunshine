#!/usr/bin/env bash
# A simulated Android phone for the tests.
#
#   phone.sh start "android-37.2;aosp_atd"   installs the system image if needed, starts the phone and waits for it
#   phone.sh restart                         restarts the running phone and waits for it
#   phone.sh take-web-view <file>            copies the phone's web view into a file
#   phone.sh give-web-view <file>            gives the phone this web view
#   phone.sh picture <apk> <file>            starts the app as it is delivered, with the real map, takes a picture,
#                                            and fails when the app has ended or doesn't show the map screen
#   phone.sh stop
set -euo pipefail

sdk=$ANDROID_HOME
adb=$sdk/platform-tools/adb

export ANDROID_AVD_HOME=$HOME/.android/avd

fail() {
  echo "phone.sh: $*" >&2
  exit 1
}

# Waits until the command succeeds, as long as the simulator runs, at most 15 min.
await() {
  local end=$((SECONDS + 900))
  until "$@" > /dev/null 2>&1; do
    if ! kill -0 "$simulator" 2> /dev/null; then tail -n 40 "$log" >&2; fail "the simulator ended"; fi
    if ((SECONDS > end)); then tail -n 40 "$log" >&2; fail "still waiting for: $*"; fi
    sleep 2
  done
}
booted() { [ "$("$adb" shell getprop sys.boot_completed)" = 1 ]; }
# Apps can be started only once the user is unlocked, a while after the start of the system.
unlocked() { "$adb" shell am get-started-user-state 0 | grep -q RUNNING_UNLOCKED; }

# Waits for the phone's start and prepares the phone for the tests.
prepare() {
  await booted
  # Right after its start the phone sometimes still refuses this.
  await "$adb" root
  "$adb" wait-for-device
  if [ "$("$adb" shell getprop ro.build.version.sdk)" = 29 ]; then
    # Android 10 gives its apps 16 MB of memory when it reads the limit too early. Its second start is in time.
    "$adb" shell "stop && setprop sys.boot_completed 0 && start"
    await booted
  fi
  await unlocked
  # Else the log holds only the last ten minutes of the tests.
  "$adb" logcat -G 16M
  # A network counts as working internet (ANDROID-3) without a word from Google's server, which a test may not reach.
  # The phone looks at this only when it connects.
  "$adb" shell "settings put global captive_portal_mode 0; svc wifi disable; svc data disable; sleep 2; svc wifi enable; svc data enable"
  # The images for tests ("atd") draw nothing without this.
  "$adb" shell setprop debug.hwui.drawing_enabled 1
  # The phone takes the simulator's keys for a keyboard of its own, which can keep the one on the screen away.
  "$adb" shell settings put secure show_ime_with_hard_keyboard 1
  # Android 15 would go back to its own time zone when a test switches the location.
  "$adb" shell settings put global auto_time_zone 0
  # The tests' tile server on this computer becomes a server of the phone itself. An app for Android 17
  # reaches the addresses of a local network only with a permission that this app doesn't need.
  "$adb" reverse tcp:8123 tcp:8123
  # The web view tells only a screen reader everything about the page, and the tests' way into the phone is none
  # for it. Without a button's action it drops the click on the button without a word (web view 149).
  "$adb" shell 'echo "webview --force-renderer-accessibility=screen-reader" > /data/local/tmp/webview-command-line'
}

case $1 in
  start)
    package="system-images;$2;x86_64"
    name=${2//;/-}
    log=${RUNNER_TEMP:-/tmp}/phone-$name.log
    # Unpacking the download fails now and then ("Error reading Zip content", two jobs of one round in December 2026),
    # so it gets three tries of 5 minutes, each without what the try before left in the SDK manager's folder for its work.
    fetch() {
      rm -rf "$sdk/.temp"
      { yes || true; } 2> /dev/null | timeout 300 "$sdk/cmdline-tools/latest/bin/sdkmanager" --install emulator "$package" > /dev/null
    }
    if ! [ -x "$sdk/emulator/emulator" ] || ! [ -d "$sdk/${package//;//}" ]; then
      fetch || fetch || fetch
    fi
    acceleration=on
    if ! [ -w /dev/kvm ]; then
      [ -z "${CI:-}" ] || fail "no KVM"
      # Without KVM, as in a cloud session, the phone is slow, but it runs.
      export ANDROID_I_WANT_MY_TCG=yes
      acceleration=off
    fi
    # A start takes a bit more than a minute on GitHub. Twice it stood still until the job's time was over, both times on
    # Android 10, and the job left no log (December 2026). So a start gets 7 minutes, then says what the simulator
    # wrote, and gets a second try with a new phone. Without KVM a start takes a quarter of an hour.
    limit=$([ $acceleration = on ] && echo 420 || echo 1800)
    mkdir -p "$ANDROID_AVD_HOME"
    for _ in 1 2; do
      echo no | "$sdk/cmdline-tools/latest/bin/avdmanager" create avd --force --name "$name" --package "$package" --device pixel_5 > /dev/null
      # With GLAsyncSwap the phone hangs during its start now and then (found on GitHub in 2026).
      nohup "$sdk/emulator/emulator" -avd "$name" -accel $acceleration -gpu swiftshader_indirect -feature -GLAsyncSwap \
        -memory 3072 -cores 4 -no-window -no-audio -no-boot-anim -no-snapshot > "$log" 2>&1 < /dev/null &
      simulator=$!
      if simulator=$simulator log=$log timeout -k 10 "$limit" "$0" prepare; then exit 0; fi
      echo "phone.sh: the phone's start failed or took more than $limit s" >&2
      tail -n 40 "$log" >&2
      kill "$simulator" 2> /dev/null && sleep 5
      kill -9 "$simulator" 2> /dev/null || true
      # A command that still waits for the phone ends with the server it talks to.
      "$adb" kill-server || true
    done
    fail "the phone didn't start"
    ;;
  prepare)
    # For `start` alone, which gives it a time limit: `simulator` and `log` come from there.
    prepare
    ;;
  restart)
    simulator=$(pgrep -o -f -- 'emulator.* -avd ')
    log=$(ls -t "${RUNNER_TEMP:-/tmp}"/phone-*.log | head -n 1)
    "$adb" reboot
    "$adb" wait-for-disconnect
    prepare
    ;;
  take-web-view)
    path=$("$adb" shell pm path com.android.webview)
    "$adb" pull "${path#package:}" "$2"
    ;;
  give-web-view)
    "$adb" install -r -d "$2"
    "$adb" shell dumpsys webviewupdate | grep 'Current WebView package'
    ;;
  picture)
    "$adb" install -r "$2"
    "$adb" shell am start -W -n com.sunshine.app/.MainActivity
    sleep 15
    "$adb" exec-out screencap -p > "$3"
    # A picture alone can't fail. The app must still run, and its page must show a control of the map screen.
    "$adb" shell pidof com.sunshine.app > /dev/null || fail "the delivered app has ended"
    for _ in 1 2 3 4 5 6; do
      "$adb" shell uiautomator dump /sdcard/delivered.xml > /dev/null 2>&1 || true
      seen=$("$adb" shell cat /sdcard/delivered.xml 2> /dev/null || true)
      if [[ $seen == *'Map information'* ]]; then exit 0; fi
      sleep 5
    done
    fail "the delivered app doesn't show the map screen"
    ;;
  stop)
    "$adb" emu kill
    until [ -z "$("$adb" devices | grep emulator)" ]; do sleep 1; done
    ;;
esac
