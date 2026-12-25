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

# Job logs and artifacts live on a separate storage host; annotations expose the
# same evidence through the GitHub API and on the run summary page.
annotate() {
  local level="$1" title="$2" body="${3:-none}"
  body="${body:0:3500}"
  body="${body//'%'/'%25'}"
  body="${body//$'\r'/'%0D'}"
  body="${body//$'\n'/'%0A'}"
  echo "::${level} title=${title}::${body}"
}

launch_output=""
activity_state=""
app_pid=""
ui_text=""
install_result="not reached"

capture_emulator_diagnostics() {
  local rc=$?
  set +e
  stop_live_logcat
  timeout 20s adb devices -l > artifacts/android-emulator-devices.txt 2>&1 || true
  timeout 30s adb logcat -d -t 8000 > artifacts/android-emulator-logcat.txt 2>&1 || true
  timeout 30s adb shell dumpsys activity activities > artifacts/android-emulator-activities.txt 2>&1 || true
  timeout 30s adb shell dumpsys window > artifacts/android-emulator-window.txt 2>&1 || true
  timeout 30s adb shell dumpsys dropbox --print data_app_anr > artifacts/android-emulator-anr.txt 2>&1 || true
  timeout 20s adb shell dumpsys package "$package_name" > artifacts/android-emulator-package.txt 2>&1 || true
  timeout 30s adb shell dumpsys dropbox --print data_app_crash data_app_native_crash > artifacts/android-emulator-crash.txt 2>&1 || true

  local logs="artifacts/android-emulator-logcat.txt artifacts/android-emulator-logcat-live.txt"
  annotate notice "Smoke summary" "script_exit=$rc
install=$install_result
pid=${app_pid:-none}
resumed=$activity_state
launch_output:
$launch_output"
  annotate notice "Visible UI text" "$ui_text"
  annotate notice "App ANR and crash lines" "$(cat $logs 2>/dev/null | grep -E "ANR in ${package_re:-$package_name}|Process: ${package_re:-$package_name}|Process ${package_re:-$package_name} .*has died|FATAL EXCEPTION" | sort -u | head -30)"
  annotate notice "All ANRs and fatal signals incl system services" "$(cat $logs 2>/dev/null | grep -E "ANR in |Fatal signal|FATAL EXCEPTION" | sort -u | head -30)"
  return 0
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

apk_path="mobile/android/app/build/outputs/apk/release/app-release.apk"
if [ ! -s "$apk_path" ]; then
  echo "Expected release APK is missing or empty: $apk_path"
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
  install_result="failed"
  echo "APK installation was not confirmed by PackageManager."
  exit 1
fi
install_result="confirmed by PackageManager"

# TCG software emulation can report boot-complete while Android framework
# services are still saturating the guest CPUs. Let the system settle before
# launching the app so a host/guest startup storm is not mistaken for an app
# startup regression. This is diagnostic stabilization, not a pass condition.
# Optional diagnostic only: the shell user may be denied /proc/pressure/cpu by
# SELinux, and some kernels do not provide it. Nothing here can end the test.
pressure_value=""
pressure_reason=""
read_cpu_pressure() {
  local out rc=0
  pressure_value=""
  out="$(timeout 10s adb shell cat /proc/pressure/cpu 2>&1)" || rc=$?
  if [ "$rc" -ne 0 ]; then
    pressure_reason="read failed (exit $rc): ${out:0:200}"
    return 1
  fi
  pressure_value="$(awk '/^some / { for (i=1; i<=NF; i++) if ($i ~ /^avg10=/) { sub(/^avg10=/, "", $i); print $i; exit } }' <<<"${out//$'\r'/}")"
  if [[ ! "$pressure_value" =~ ^[0-9]+([.][0-9]+)?$ ]]; then
    pressure_reason="empty or unexpected output: ${out:0:200}"
    return 1
  fi
}

echo "Sampling Android CPU pressure before app launch (diagnostic only)..."
stable_samples=0
unavailable_samples=0
for attempt in $(seq 1 18); do
  if read_cpu_pressure; then
    echo "Android CPU pressure avg10=$pressure_value%."
    if awk -v p="$pressure_value" 'BEGIN { exit !(p <= 35.0) }'; then
      stable_samples=$((stable_samples + 1))
      if [ "$stable_samples" -ge 3 ]; then break; fi
    else
      stable_samples=0
    fi
  else
    stable_samples=0
    unavailable_samples=$((unavailable_samples + 1))
    echo "CPU pressure measurement unavailable: $pressure_reason"
    if [ "$unavailable_samples" -ge 3 ]; then break; fi
  fi
  sleep 5
done
if [ "$unavailable_samples" -ge 3 ]; then
  annotate warning "CPU pressure unavailable" "$pressure_reason. Continuing to the launch checks; CPU stability is unknown."
elif [ "$stable_samples" -lt 3 ]; then
  annotate warning "CPU pressure elevated" "Last avg10=${pressure_value:-unknown}. Continuing to the launch checks."
fi

# Capture the full launch window rather than relying only on Android's
# circular log buffer, which expired before diagnostics in the prior run.
adb_call shell am force-stop "$package_name"
adb logcat -c || echo "::warning::Could not clear logcat before launch."
adb logcat -v threadtime > artifacts/android-emulator-logcat-live.txt 2>&1 &
logcat_pid=$!
sleep 2

echo "Launching the app's declared Expo MainActivity..."
launch_rc=0
launch_output=$(timeout 180s adb shell am start -W -n "$main_activity" 2>&1) || launch_rc=$?
if [ "$launch_rc" -eq 124 ]; then
  echo "::warning::am start -W timed out; launch is decided by the independent checks below."
elif [ "$launch_rc" -ne 0 ]; then
  printf '%s\n' "$launch_output"
  echo "Android ActivityManager could not launch $main_activity (exit $launch_rc)."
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

# dumpsys may print the component as pkg/.Name or pkg/pkg.Name. Match the exact
# launcher component on a resumed-activity line, not two loose substrings.
package_re="${package_name//./\\.}"
activity_class="${main_activity#*/}"
activity_re="${activity_class//./\\.}"
if [[ "$activity_class" == "$package_name".* ]]; then
  short_class="${activity_class#"$package_name"}"
  activity_re="(${activity_re}|${short_class//./\\.})"
fi
component_re="${package_re}/${activity_re}([^A-Za-z0-9_.]|\$)"

is_app_resumed() {
  activity_state="$(timeout 20s adb shell dumpsys activity activities 2>/dev/null | grep -E 'ResumedActivity|topResumedActivity' | tail -5 || true)"
  grep -Eq "$component_re" <<<"$activity_state"
}

fail_on_app_failure() {
  local found dropbox
  found="$(grep -E "ANR in ${package_re}([^A-Za-z0-9_.]|\$)|Process: ${package_re}(,|\$)|Process ${package_re} \(pid [0-9]+\) has died" artifacts/android-emulator-logcat-live.txt | head -5 || true)"
  dropbox="$(timeout 30s adb shell dumpsys dropbox --print data_app_anr data_app_crash data_app_native_crash 2>/dev/null | grep -E "^Process: ${package_re}([^A-Za-z0-9_.]|\$)" | head -5 || true)"
  if [ -n "$found$dropbox" ]; then
    annotate error "STS School ANR or crash" "$found
$dropbox"
    exit 1
  fi
}

fail_launch() {
  annotate error "Launch check failed" "$1"
  exit 1
}

echo "Waiting up to 6 minutes for $main_activity to become the resumed foreground activity..."
foreground_seen=false
deadline=$((SECONDS + 360))
while [ "$SECONDS" -lt "$deadline" ]; do
  fail_on_app_failure
  if is_app_resumed; then
    foreground_seen=true
    break
  fi
  sleep 4
done
[ "$foreground_seen" = true ] || fail_launch "The launcher activity never became the resumed foreground activity."

app_pid="$(timeout 15s adb shell pidof "$package_name" 2>/dev/null | tr -d '\r' || true)"
[[ "$app_pid" =~ ^[0-9]+$ ]] || fail_launch "No single live app process was found (pidof: ${app_pid:-empty})."

# A foreground activity can still be blank or showing an error. Require the
# app's own login screen, which only appears once its JavaScript has rendered.
echo "Waiting up to 3 minutes for the STS School login screen..."
login_seen=false
deadline=$((SECONDS + 180))
while [ "$SECONDS" -lt "$deadline" ]; do
  fail_on_app_failure
  if timeout 60s adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; then
    timeout 30s adb exec-out cat /sdcard/ui.xml > artifacts/android-emulator-ui.txt 2>/dev/null || true
    ui_text="$(grep -oE 'text="[^"]+"' artifacts/android-emulator-ui.txt | head -30 || true)"
    if grep -Fq 'text="Sow the Seed Schools"' artifacts/android-emulator-ui.txt && grep -Fq "package=\"$package_name\"" artifacts/android-emulator-ui.txt; then
      login_seen=true
      break
    fi
  fi
  sleep 5
done
if [ "$login_seen" != true ]; then
  timeout 30s adb exec-out screencap -p > artifacts/android-emulator-screen.png || true
  fail_launch "The login screen did not render."
fi

echo "Login screen rendered. Observing foreground stability for at least 60 seconds..."
deadline=$((SECONDS + 60))
while [ "$SECONDS" -lt "$deadline" ]; do
  fail_on_app_failure
  current_pid="$(timeout 15s adb shell pidof "$package_name" 2>/dev/null | tr -d '\r' || true)"
  [ "$current_pid" = "$app_pid" ] || fail_launch "App process changed or exited (was $app_pid, now ${current_pid:-none})."
  is_app_resumed || fail_launch "The launcher activity left the foreground during the stability check."
  sleep 3
done
fail_on_app_failure

echo "Capturing the foreground application screen..."
timeout 30s adb exec-out screencap -p > artifacts/android-emulator-screen.png || true

annotate notice "Smoke test passed" "Login screen rendered; $main_activity stayed foreground for 60s with pid $app_pid; no STS School ANR or crash recorded."
exit 0
