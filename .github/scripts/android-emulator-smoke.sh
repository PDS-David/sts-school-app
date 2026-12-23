#!/usr/bin/env bash
set -euo pipefail

mkdir -p artifacts
package_name="ng.edu.sowtheseed.school"
main_activity="$package_name/.MainActivity"

capture_emulator_diagnostics() {
  timeout 20s adb devices -l > artifacts/android-emulator-devices.txt 2>&1 || true
  timeout 30s adb logcat -d -t 8000 > artifacts/android-emulator-logcat.txt 2>&1 || true
  timeout 30s adb shell dumpsys activity activities > artifacts/android-emulator-activities.txt 2>&1 || true
  timeout 20s adb shell dumpsys package "$package_name" > artifacts/android-emulator-package.txt 2>&1 || true
}
trap capture_emulator_diagnostics EXIT

adb_call() {
  timeout 90s adb "$@"
}

adb_install() {
  timeout 600s adb install --no-streaming -r "$@"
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
if adb_install "$apk_path"; then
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

echo "Launching the app's declared Expo MainActivity directly (avoids launcher/Google app startup)..."
launch_output=""
if ! launch_output=$(timeout 180s adb shell am start -W -n "$main_activity" 2>&1); then
  printf '%s\n' "$launch_output"
  echo "Android ActivityManager could not launch $main_activity."
  exit 1
fi
printf '%s\n' "$launch_output"
if ! printf '%s\n' "$launch_output" | grep -q 'Status: ok'; then
  echo "ActivityManager did not report a successful activity launch."
  exit 1
fi

# Confirm the app owns a process; permit slow TCG startup without using monkey,
# which starts the launcher and several heavyweight Google services on this runner.
for attempt in $(seq 1 120); do
  if timeout 30s adb shell pidof "$package_name" 2>/dev/null | grep -q '[0-9]'; then
    echo "Android emulator smoke test passed: package installed and MainActivity process running."
    exit 0
  fi
  sleep 2
done

echo "The MainActivity launch returned success, but the application process did not remain running."
exit 1
