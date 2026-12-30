#!/usr/bin/env bash
# Builds the debug app with a server address on the phone itself, and runs the tests on the emulator that adb sees.
# Usage: run.sh <folder for the pictures>
set -euo pipefail

mkdir -p "$1"
pictures=$(cd "$1" && pwd)
cd "$(dirname "$0")/../../.."
app=com.remo.aadhayavyaya.widget

# First the same app as a much newer version, for the test of an update.
newer=$(mktemp -d)/newer.apk
./gradlew --no-daemon -PtestServer=http://127.0.0.1:8099 -PtestVersion=9999 assembleDebug
cp app/build/outputs/apk/debug/app-debug.apk "$newer"
./gradlew --no-daemon -PtestServer=http://127.0.0.1:8099 assembleDebug assembleDebugAndroidTest

adb wait-for-device
# The tests empty the app, so never on somebody's phone.
if [ "$(adb shell getprop ro.kernel.qemu)$(adb shell getprop ro.boot.qemu)" = "" ]; then
  echo "This is not an emulator." >&2
  exit 1
fi
# shellcheck disable=SC2016
timeout 600 adb shell 'while [ "$(getprop sys.boot_completed)" != 1 ]; do sleep 1; done'
if [ "$(adb shell getprop ro.build.version.sdk)" = 29 ]; then
  adb root # only there, switching to dark mode takes more than the shell may do
  sleep 3
  adb wait-for-device
fi
adb shell settings put global hide_error_dialogs 1
adb shell settings put secure show_ime_with_hard_keyboard 1
# Pictures without half-finished transitions. Animations inside a screen or the widget go on.
adb shell settings put global window_animation_scale 0
adb shell settings put global transition_animation_scale 0
adb shell wm dismiss-keyguard
adb uninstall "$app" > /dev/null 2>&1 || true
adb install -r app/build/outputs/apk/debug/app-debug.apk
adb install -r app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk

result=0
log=$(mktemp)
tests() {
  timeout 1500 adb shell am instrument -w "$@" "$app.test/$app.PhoneTestRunner" | tee "$log" || true
  # The command itself always reports success.
  grep -q '^OK ([1-9]' "$log" || result=1
}
screenshot() {
  adb exec-out screencap -p > "$pictures/$1.png"
}

tests -e notClass "$app.RestartTest"

# Saved offline, killed twice (once by the tests' end, once as an app that a person has opened), and still there.
tests -e class "$app.RestartTest#first"
for time in 1 2; do
  timeout 60 adb shell am start -W -n "$app/.AppActivity" || result=1 # it never answers if the app crashes
  sleep 3
  [ "$time" = 1 ] && adb shell "run-as $app kill -9 \$(pidof $app)" && sleep 2
done
adb shell input tap 500 2000 # an empty place: like a finger, and not like a keyboard, which outlines things
sleep 1
screenshot app-4-after-restart
if [ "$(adb shell "run-as $app cat files/queue" | grep -c Eggs)" != 1 ]; then
  echo "The expense is not in the queue after the restart." >&2
  result=1
fi
tests -e class "$app.RestartTest#second"

# Before the update, which has other pictures.
adb exec-out "run-as $app tar -c -C files pictures" | tar -x -C "$pictures" --strip-components=1
python3 app/src/androidTest/offline.py "$pictures" || result=1
python3 app/src/androidTest/update.py "$newer" "$pictures" || result=1

# The real web app, only to look at: its login page. Nobody signs in here.
./gradlew --no-daemon assembleDebug
adb uninstall "$app" > /dev/null 2>&1 || true
adb install -r app/build/outputs/apk/debug/app-debug.apk
timeout 60 adb shell am start -W -n "$app/.AppActivity" || result=1 # it never answers if the app crashes
sleep 20
screenshot page-6-real-web-app
# And once more without internet: the page that sw.js has saved.
adb shell 'svc wifi disable; svc data disable'
sleep 5
adb shell am force-stop "$app"
timeout 60 adb shell am start -W -n "$app/.AppActivity" || result=1
sleep 15
screenshot page-7-real-web-app-no-internet
adb shell 'svc wifi enable; svc data enable'

# The icon among the other apps.
adb shell input keyevent KEYCODE_HOME
sleep 2
adb shell input swipe 540 1900 540 500 200
sleep 3
screenshot icon-1-all-apps

adb logcat -d -b crash > "$pictures/crashes.txt"
ls -l "$pictures"
exit "$result"
