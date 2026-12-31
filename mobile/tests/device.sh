#!/usr/bin/env bash
set -euo pipefail
outputs=mobile/android/app/build/outputs/apk
signer=$(find "$ANDROID_HOME/build-tools" -name apksigner | sort -V | tail -1)
candidate="$RUNNER_TEMP/gaojiu-test.apk"
# Both APKs need the same certificate for instrumentation of a release build.
keystore="$RUNNER_TEMP/device-test.p12"
keytool -genkeypair -noprompt -storetype PKCS12 -keystore "$keystore" -storepass android \
    -alias device-test -keyalg RSA -keysize 2048 -validity 30 -dname 'CN=Ephemeral Android CI'
test_apk="$RUNNER_TEMP/gaojiu-instrumentation.apk"
sign_args=(--ks "$keystore" --ks-key-alias device-test --ks-pass pass:android)
"$signer" sign "${sign_args[@]}" --out "$candidate" "$outputs/release/app-release-unsigned.apk"
"$signer" sign "${sign_args[@]}" --out "$test_apk" "$outputs/androidTest/debug/app-debug-androidTest.apk"
# Never change connectivity or test app state on an existing installation or a physical device.
[[ "$(adb shell getprop ro.kernel.qemu | tr -d '\r')" == 1 ]]
packages=$(adb shell pm list packages com.gaojiu.career)
if grep -Eq '^package:com\.gaojiu\.career(\.test)?[[:space:]]*$' <<< "$packages"; then
    echo 'Use a clean disposable test emulator.' >&2
    exit 1
fi
adb shell cmd connectivity airplane-mode enable
adb shell svc wifi disable
adb shell svc data disable
[[ "$(adb shell settings get global airplane_mode_on | tr -d '\r')" == 1 ]]
adb install "$candidate"
adb install "$test_apk"
# Use the same locally signed artifacts in two independent runs on the disposable CI emulator.
# The preflight above excludes existing installations.
run_offline_suite() {
    local report="$1"
    adb shell am instrument -w -r -e class com.gaojiu.career.OfflineJourneyTest com.gaojiu.career.test/androidx.test.runner.AndroidJUnitRunner | tee "$report"
    grep -Fq 'OK (4 tests)' "$report"
    node mobile/tests/launch-state.mjs "$report"
    node mobile/tests/native-press.mjs "$report"
    grep -Fq 'exam actions: all four targets in view, native save without scrolling' "$report"
    grep -Fq 'exam actions: native simulate after reopening manual rank, no automatic scrolling' "$report"
    grep -Fq 'manual rank: real tap and native typing replaced 18876 with 45 through save and reopen' "$report"
    grep -Fq 'show more: real tap revealed WHU 107 law after delayed records' "$report"
    grep -Fq 'subjects: WHU 213 chemistry and 107 law unrestricted after physics, list and picker' "$report"
    grep -Fq 'picker: first native tap closed WHU 107 law source after reading text and scrolling back' "$report"
    grep -Fq 'picker: same native tap position closed WHU 107 law after both withheld years arrived' "$report"
    grep -Fq 'WHU 107 law: native down and up retained the intended major after delayed history' "$report"
    grep -Fq 'BIT 104: nine clear major titles and native arrow tap opened the intended major without selecting it' "$report"
    grep -Fq 'score notes: trusted WHU 213 minimum, equivalent and original picker taps opened unselected 078' "$report"
    grep -Fq 'first group expanded by native touch without scrolling' "$report"
    grep -Fq 'grid prices 80000 and 5850 occupy one line inside their cells' "$report"
    grep -Fq 'source: native bottom tap exposed WHU 107 law requirement and raw plan above navigation, then closed' "$report"
    grep -Fq 'native cancel and delete major 107, retain 213, cancel and delete group 213, verified both reloads' "$report"
}
run_offline_suite "$RUNNER_TEMP/gaojiu-android-test.txt"

# The 320-wide scrolling control and 375-wide single-card case exercise different bounds.
# Only this ephemeral CI emulator may reset the synthetic test application between runs.
if [[ "${GITHUB_ACTIONS:-}" != 'true' ]]; then
    echo 'Only the original viewport was tested. 375px is reserved for CI.' >&2
    exit 0
fi
grep -Fq '"width":320' "$RUNNER_TEMP/gaojiu-android-test.txt"
[[ "$(adb shell getprop ro.kernel.qemu | tr -d '\r')" == 1 ]]
[[ "$(adb shell pm clear com.gaojiu.career | tr -d '\r')" == 'Success' ]]
trap 'adb shell wm size reset' EXIT
adb shell wm size 375x860
adb shell wm size
run_offline_suite "$RUNNER_TEMP/gaojiu-android-test-375.txt"
grep -Fq '"width":375' "$RUNNER_TEMP/gaojiu-android-test-375.txt"

# Supplemental 960-wide, release WebView, on this fresh CI emulator only.
[[ "$(adb shell getprop ro.kernel.qemu | tr -d '\r')" == 1 ]]
[[ "$(adb shell pm clear com.gaojiu.career | tr -d '\r')" == 'Success' ]]
adb shell wm size 960x680
adb shell wm size
adb shell dumpsys webviewupdate | grep -F 'Current WebView package'
extra="$RUNNER_TEMP/gaojiu-android-sheet-source.txt"
adb shell am instrument -w -r -e class com.gaojiu.career.NativeSheetProbeTest com.gaojiu.career.test/androidx.test.runner.AndroidJUnitRunner | tee "$extra"
grep -Fq 'OK (1 test)' "$extra"
grep -Fq 'sheet670 four trusted native taps stayed on source' "$extra"
