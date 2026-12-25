#!/usr/bin/env bash
set -euo pipefail

mkdir -p artifacts
# Derive the installed package from the generated native Gradle project and
# resolve the launcher component from the generated manifest. This prevents a
# stale Expo app.json value or guessed activity from producing a false pass.
gradle_file="mobile/android/app/build.gradle"
manifest_file="mobile/android/app/src/main/AndroidManifest.xml"
if [ ! -s "$gradle_file" ] || [ ! -s "$manifest_file" ]; then
  echo "Generated Android Gradle file or manifest is missing."
  exit 1
fi
package_name="$(python3 - "$gradle_file" <<'PY'
import re, sys
text = open(sys.argv[1], encoding="utf-8").read()
match = re.search(r'''(?m)^\s*applicationId\s*(?:=\s*)?["']([^"']+)["']''', text)
if not match:
    raise SystemExit("Could not resolve applicationId from generated app/build.gradle")
print(match.group(1))
PY
)"
main_activity="$(python3 - "$manifest_file" "$package_name" <<'PY'
import sys
import xml.etree.ElementTree as ET
manifest, package = sys.argv[1:]
root = ET.parse(manifest).getroot()
android = "{http://schemas.android.com/apk/res/android}"
for tag in ("activity", "activity-alias"):
    for node in root.findall(f".//{tag}"):
        is_launcher = False
        for intent in node.findall("intent-filter"):
            actions = {x.attrib.get(android + "name") for x in intent.findall("action")}
            categories = {x.attrib.get(android + "name") for x in intent.findall("category")}
            if "android.intent.action.MAIN" in actions and "android.intent.category.LAUNCHER" in categories:
                is_launcher = True
                break
        if is_launcher:
            name = node.attrib.get(android + "name") or node.attrib.get(android + "targetActivity")
            if not name:
                raise SystemExit("Launcher activity has no android:name")
            if name.startswith("."):
                name = package + name
            elif "." not in name:
                name = package + "." + name
            print(package + "/" + name)
            raise SystemExit(0)
raise SystemExit("No MAIN/LAUNCHER activity found in generated AndroidManifest.xml")
PY
)"
if [ -z "$package_name" ] || [ -z "$main_activity" ]; then
  echo "Could not resolve Android package and launcher activity from generated native files."
  exit 1
fi
echo "Resolved Android package: $package_name"
echo "Resolved launcher activity: $main_activity"
echo "Package ID and MAIN/LAUNCHER component were read from the generated native Android project."
logcat_pid=""

stop_live_logcat() {
  if [ -n "$logcat_pid" ]; then
    kill "$logcat_pid" 2>/dev/null || true
    wait "$logcat_pid" 2>/dev/null || true
    logcat_pid=""
  fi
}

capture_emulator_diagnostics() {
  stop_live_logcat
  timeout 20s adb devices -l > artifacts/android-emulator-devices.txt 2>&1 || true
  timeout 30s adb logcat -d -t 8000 > artifacts/android-emulator-logcat.txt 2>&1 || true
  timeout 30s adb shell dumpsys activity activities > artifacts/android-emulator-activities.txt 2>&1 || true
  timeout 30s adb shell dumpsys window > artifacts/android-emulator-window.txt 2>&1 || true
  timeout 30s adb shell dumpsys dropbox --print data_app_anr > artifacts/android-emulator-anr.txt 2>&1 || true
  timeout 20s adb shell dumpsys package "$package_name" > artifacts/android-emulator-package.txt 2>&1 || true
}
trap capture_emulator_diagnostics EXIT

adb_call() {
  timeout 90s adb "$@"
}

is_app_installed() {
  timeout 60s adb shell pm path "$package_name" 2>/dev/null | grep -q '^package:'
}

echo "Waiting up to 90 seconds for the Android emulator..."
if ! timeout 90s adb wait-for-device; then
  echo "Android emulator did not become available within 90 seconds."
  exit 1
fi

package_manager_ready=0
for attempt in $(seq 1 90); do
  if adb_call shell cmd package list packages >/dev/null 2>&1; then
    package_manager_ready=1
    break
  fi
  sleep 2
done
if [ "$package_manager_ready" -ne 1 ]; then
  echo "Android package manager did not become ready within 180 seconds."
  exit 1
fi

apk_path="mobile/android/app/build/outputs/apk/debug/app-debug.apk"
if [ ! -s "$apk_path" ]; then
  echo "Expected debug APK is missing or empty: $apk_path"
  exit 1
fi

echo "Installing APK (up to 10 minutes under TCG software emulation)..."
if timeout 600s adb install --no-streaming -r "$apk_path"; then
  installed=1
else
  installed=0
  echo "ADB install did not return success; checking whether PackageManager committed the APK..."
  for attempt in $(seq 1 6); do
    if is_app_installed; then
      installed=1
      echo "PackageManager confirms the app is installed despite the ADB timeout."
      break
    fi
    sleep 10
  done
fi
if [ "$installed" -ne 1 ] || ! is_app_installed; then
  echo "APK installation was not confirmed by PackageManager."
  exit 1
fi

# TCG software emulation can report boot-complete while Android framework
# services are still saturating the guest CPUs. Let the system settle before
# launching the app so a host/guest startup storm is not mistaken for an app
# startup regression. This is diagnostic stabilization, not a pass condition.
echo "Waiting for Android framework CPU pressure to settle before app launch..."
stable_samples=0
for attempt in $(seq 1 18); do
  pressure="$(timeout 10s adb shell cat /proc/pressure/cpu 2>/dev/null | awk '/^some / { for (i=1; i<=NF; i++) if ($i ~ /^avg10=/) { sub(/^avg10=/, "", $i); print $i; exit } }' | tr -d '\r')"
  if [[ "$pressure" =~ ^[0-9]+([.][0-9]+)?$ ]] && awk -v p="$pressure" 'BEGIN { exit !(p <= 35.0) }'; then
    stable_samples=$((stable_samples + 1))
    if [ "$stable_samples" -ge 3 ]; then
      echo "Android CPU pressure settled (avg10=$pressure%)."
      break
    fi
  else
    stable_samples=0
    echo "Android CPU pressure remains elevated (avg10=${pressure:-unavailable}%)."
  fi
  sleep 5
done
if [ "$stable_samples" -lt 3 ]; then
  echo "::warning::Android CPU pressure did not settle within 90 seconds; continuing so the app-startup/ANR evidence remains visible."
fi

# Capture the full launch window rather than relying only on Android's
# circular log buffer, which expired before diagnostics in the prior run.
adb logcat -c
adb logcat -v threadtime > artifacts/android-emulator-logcat-live.txt 2>&1 &
logcat_pid=$!
sleep 2

adb_call shell am force-stop "$package_name"
echo "Launching the app's declared Expo MainActivity..."
launch_output=""
if ! launch_output=$(timeout 180s adb shell am start -W -n "$main_activity" 2>&1); then
  printf '%s\n' "$launch_output"
  echo "Android ActivityManager could not launch $main_activity."
  exit 1
fi
printf '%s\n' "$launch_output"
if printf '%s\n' "$launch_output" | grep -Eqi '(^|[[:space:]])Error:|Exception|Unable to resolve'; then
  echo "ActivityManager reported an explicit launch error."
  exit 1
fi
if ! printf '%s\n' "$launch_output" | grep -q 'Status: ok'; then
  echo "::warning::ActivityManager omitted the optional 'Status: ok' line; the subsequent resumed-activity, process-liveness and app-ANR checks will determine launch success."
fi

echo "Waiting up to 6 minutes for MainActivity to become the resumed foreground activity..."
foreground_seen=false
activity_state=""
for attempt in $(seq 1 90); do
  if grep -Fq "ANR in $package_name" artifacts/android-emulator-logcat-live.txt; then
    echo "Android reported an application-not-responding event for $package_name."
    grep -F "ANR in $package_name" artifacts/android-emulator-logcat-live.txt | tail -5 || true
    exit 1
  fi

  activity_state="$(timeout 10s adb shell dumpsys activity activities 2>/dev/null | grep -E 'ResumedActivity:|topResumedActivity=' | tail -5 || true)"
  if [[ "$activity_state" == *"$package_name"* && "$activity_state" == *"MainActivity"* ]]; then
    foreground_seen=true
    break
  fi
  sleep 4
done

if [ "$foreground_seen" != true ]; then
  echo "MainActivity did not become the resumed foreground activity."
  printf '%s\n' "$activity_state"
  echo "Application startup diagnostics:"
  grep -E "$package_name|AndroidRuntime|ReactNativeJS|FATAL EXCEPTION|Fatal signal|ANR in" artifacts/android-emulator-logcat-live.txt | tail -120 || true
  exit 1
fi

echo "MainActivity is foreground. Verifying it remains foreground and no app ANR is reported..."
for attempt in $(seq 1 5); do
  if grep -Fq "ANR in $package_name" artifacts/android-emulator-logcat-live.txt; then
    echo "Android reported an application-not-responding event for $package_name."
    grep -F "ANR in $package_name" artifacts/android-emulator-logcat-live.txt | tail -5 || true
    exit 1
  fi
  if ! timeout 15s adb shell pidof "$package_name" 2>/dev/null | grep -q '[0-9]'; then
    echo "The Android app process exited after MainActivity became foreground."
    exit 1
  fi
  activity_state="$(timeout 10s adb shell dumpsys activity activities 2>/dev/null | grep -E 'ResumedActivity:|topResumedActivity=' | tail -5 || true)"
  if [[ "$activity_state" != *"$package_name"* || "$activity_state" != *"MainActivity"* ]]; then
    echo "MainActivity left the foreground during the stability check."
    printf '%s\n' "$activity_state"
    exit 1
  fi
  sleep 2
done

echo "Capturing the foreground application screen..."
timeout 30s adb exec-out screencap -p > artifacts/android-emulator-screen.png || true

echo "Android emulator smoke test passed: MainActivity remained foreground, the app process stayed alive, and no app ANR was reported."
exit 0
