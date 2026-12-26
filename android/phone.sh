#!/usr/bin/env bash
# A simulated Android phone for the tests.
#
#   phone.sh start "android-37.2;aosp_atd"   installs the system image if needed, starts the phone and waits for it
#   phone.sh take-web-view <file>            copies the phone's web view into a file
#   phone.sh give-web-view <file>            gives the phone this web view
#   phone.sh stop
set -euo pipefail

sdk=$ANDROID_HOME
adb=$sdk/platform-tools/adb

case $1 in
  start)
    package="system-images;$2;x86_64"
    name=${2//;/-}
    [ -d "$sdk/${package//;//}" ] || { yes || true; } | "$sdk/cmdline-tools/latest/bin/sdkmanager" --install emulator "$package" > /dev/null
    echo no | "$sdk/cmdline-tools/latest/bin/avdmanager" create avd --force --name "$name" --package "$package" --device pixel_5 > /dev/null
    # Without KVM (in a cloud session), the phone is slow, but it runs.
    [ -w /dev/kvm ] || export ANDROID_I_WANT_MY_TCG=yes
    acceleration=$([ -w /dev/kvm ] && echo on || echo off)
    nohup "$sdk/emulator/emulator" -avd "$name" -accel "$acceleration" -gpu swiftshader_indirect -memory 3072 -cores 4 \
      -no-window -no-audio -no-boot-anim -no-snapshot > "/tmp/phone-$name.log" 2>&1 &
    timeout 900 "$adb" wait-for-device
    timeout 900 bash -c "until [ \"\$('$adb' shell getprop sys.boot_completed 2>/dev/null)\" = 1 ]; do sleep 2; done"
    "$adb" root
    "$adb" wait-for-device
    # Apps can be started only once the user is unlocked, a while after the start of the system.
    timeout 900 bash -c "until '$adb' shell am get-started-user-state 0 | grep -q RUNNING_UNLOCKED; do sleep 2; done"
    # The images for tests ("atd") draw nothing without this.
    "$adb" shell setprop debug.hwui.drawing_enabled 1
    ;;
  take-web-view)
    path=$("$adb" shell pm path com.android.webview)
    "$adb" pull "${path#package:}" "$2"
    ;;
  give-web-view)
    "$adb" install -r -d "$2"
    "$adb" shell dumpsys webviewupdate | grep 'Current WebView package'
    ;;
  stop)
    "$adb" emu kill
    until [ -z "$("$adb" devices | grep emulator)" ]; do sleep 1; done
    ;;
esac
