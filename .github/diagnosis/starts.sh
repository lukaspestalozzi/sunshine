#!/usr/bin/env bash
# TEMPORARY: how often does a fresh start and a repeated one leave a screen reader without the controls?
adb=$ANDROID_HOME/platform-tools/adb
round() { # name, flags of the start
  bad=0; empty=0
  for i in $(seq 30); do
    [ "$1" = fresh ] && $adb shell am force-stop com.sunshine.app
    $adb shell am start -W -f "$2" -n com.sunshine.app/.MainActivity > /dev/null
    sleep 2.5
    out=$($adb shell 'rm -f /data/local/tmp/w.xml; uiautomator dump /data/local/tmp/w.xml > /dev/null 2>&1; cat /data/local/tmp/w.xml')
    if ! grep -q 'WebView' <<< "$out"; then empty=$((empty + 1)); [ $empty = 1 ] && echo "DIAG $1 $i no page: ${out:0:300}"
    elif ! grep -q '"Zoom in"' <<< "$out"; then bad=$((bad + 1)); fi
  done
  echo "DIAG $1: $bad of 30 starts without the control, $empty without a page, process $($adb shell pidof com.sunshine.app)"
}
for turn in 1 2; do
  round fresh 0x10000000
  round repeated 0x10008000
done
