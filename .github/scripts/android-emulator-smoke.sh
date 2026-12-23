#!/usr/bin/env bash
set -euo pipefail

mkdir -p artifacts
package_name="ng.edu.sowtheseed.school"

# Always preserve diagnostics, including when a bounded ADB command fails.
capture_emulator_diagnostics() {
  timeout 20s adb devices -l > artifacts/android-emulator-devices.txt 2>&1 || true
  timeout 20s adb logcat -d -t 5000 > artifacts/android-emulator-logcat.txt 2>&1 || true
}
trap capture_emulator_diagnostics EXIT

adb_call() {
  timeout 90s adb "$@"
}

# TCG software emulation is much slower than KVM. Give package installation
# one long bounded attempt instead of starting duplicate PackageInstaller
# sessions while the first install is still being committed.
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

# Wait up to 180 seconds for Android's package manager to become responsive.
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
  # PackageManager can finish an install while the host-side ADB command
  # times out. Confirm the actual installed package before attempting any retry.
  for attempt in $(seq 1 6); do
    if is_app_installed; then
      installed=1
      echo "PackageManager confirms the app is installed despite the ADB timeout."
      break
    fi
    sleep 10
  done
fi

if [ "$installed" -ne 1 ]; then
  echo "APK installation was not confirmed by PackageManager."
  exit 1
fi

adb_call shell am force-stop "$package_name"
adb_call shell monkey -p "$package_name" 1

# Verify that the application process starts within 60 seconds.
for attempt in $(seq 1 60); do
  if adb_call shell pidof "$package_name" >/dev/null 2>&1; then
    echo "Android emulator smoke test passed."
    exit 0
  fi
  sleep 1
done

echo "Installed app did not remain running after launch."
exit 1
