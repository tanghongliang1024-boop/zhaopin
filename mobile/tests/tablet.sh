#!/usr/bin/env bash
set -euo pipefail
# Isolated push-only CI run on a fresh API 35 emulator. No real devices.
[[ "$GITHUB_ACTIONS" == true && "$GITHUB_REF" == refs/heads/codex/tablet-770 ]]
[[ "$GITHUB_REPOSITORY" == tanghongliang1024-boop/zhaopin ]]
[[ "$(adb get-serialno)" =~ ^emulator-[0-9]+$ ]]
[[ "$(adb shell getprop ro.build.version.sdk | tr -d '\r')" == 35 ]]
[[ "$GITHUB_SHA" == "$(git rev-parse HEAD)" ]]
[[ "$GITHUB_RUN_ID" =~ ^[1-9][0-9]*$ && "$GITHUB_RUN_ATTEMPT" =~ ^[1-9][0-9]*$ ]]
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

# Upright virtual screen only. The application WebView is physically relaid out, never CSS-zoomed.
trap 'adb shell wm size reset; adb shell wm density reset' EXIT
adb shell wm size 1664x1856
proof="$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT-$GITHUB_SHA"
evidence="$RUNNER_TEMP/tablet770-webview-proof"
mkdir "$evidence"
{
    date --iso-8601=seconds
    echo "QA $GITHUB_SHA"
    echo "proof $proof"
    echo 'app baseline bf39d73fad5d95e2633a46180aed930a19463567'
    echo 'app tree c44bf32dfd92942c437d2834f2766090c0a611f8'
    echo "dist $(git rev-parse HEAD:dist)"
    sha256sum "$outputs/release/app-release-unsigned.apk"
    adb shell getprop ro.build.version.sdk
    adb shell wm size
    adb shell dumpsys webviewupdate | grep -F 'Current WebView package'
} | tr -d '\r' | tee "$evidence/build.txt"
grep -Fxq 'Override size: 1664x1856' "$evidence/build.txt"
failed=0
for id in w0 w1 w2 w3 z0 z1 z2 z3 z4; do
    if [[ $id == z* ]]; then dpi=200; else dpi=160; fi
    [[ "$(adb shell getprop ro.kernel.qemu | tr -d '\r')" == 1 ]]
    [[ "$(adb shell settings get global airplane_mode_on | tr -d '\r')" == 1 ]]
    if [[ $id == w0 || $id == z0 ]]; then adb shell wm density "$dpi"; fi
    actual=$(adb shell wm density | tr -d '\r' | awk '/^(Physical|Override) density: / {last=$3} END {print last}')
    [[ "$actual" == "$dpi" ]]
    [[ "$(adb shell pm clear com.gaojiu.career | tr -d '\r')" == Success ]]
    echo "Starting $id $dpi $proof"
    report="$RUNNER_TEMP/tablet770-$id.txt"
    if ! adb shell am instrument -w -r -e trial "$id" -e proof "$proof" \
        -e class com.gaojiu.career.OfflineJourneyTest#sheetAcrossBreakpoints \
        com.gaojiu.career.test/androidx.test.runner.AndroidJUnitRunner | tee "$report"; then
        failed=1
    fi
    if ! node mobile/tests/tablet-proof.mjs "$id" "$proof" "$report" "$evidence/$id.json"; then
        echo "::error::Android tablet trial failed $id"
        failed=1
    fi
done
[[ "$failed" == 0 ]]
[[ "$(find "$evidence" -name '*.json' | wc -l)" -eq 9 ]]
