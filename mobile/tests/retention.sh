#!/usr/bin/env bash
set -euo pipefail
# Refuse everything except the disposable emulator provisioned by this single GitHub Actions job.
[[ "$GITHUB_ACTIONS" == true && "$GITHUB_REF" == refs/heads/codex/retention-778 ]]
[[ "$GITHUB_REPOSITORY" == tanghongliang1024-boop/zhaopin ]]
[[ "$(adb get-serialno)" =~ ^emulator-[0-9]+$ ]]
[[ "$(adb shell getprop ro.build.version.sdk | tr -d '\r')" == 35 ]]
[[ "$(adb shell getprop ro.kernel.qemu | tr -d '\r')" == 1 ]]
packages=$(adb shell pm list packages com.gaojiu.career)
if grep -Eq '^package:com\.gaojiu\.career(\.test)?[[:space:]]*$' <<< "$packages"; then
    echo 'Use a clean disposable test emulator.' >&2
    exit 1
fi
adb shell cmd connectivity airplane-mode enable
adb shell svc wifi disable
adb shell svc data disable
assert_offline() {
    [[ "$(adb shell getprop ro.kernel.qemu | tr -d '\r')" == 1 ]]
    [[ "$(adb shell settings get global airplane_mode_on | tr -d '\r')" == 1 ]]
}
assert_offline
trap 'adb shell wm size reset; adb shell wm density reset' EXIT
adb shell wm size 375x860
adb shell wm density 160
adb shell wm size
adb shell wm density
# A new throwaway CI certificate shared by exactly the two builds and their instrumentation APK.
keys="$RUNNER_TEMP/retention-test.p12"
signer=$(find "$ANDROID_HOME/build-tools" -name apksigner | sort -V | tail -1)
keytool -genkeypair -noprompt -storetype PKCS12 -keystore "$keys" -storepass android \
    -alias retention-test -keyalg RSA -keysize 2048 -validity 30 -dname 'CN=Ephemeral Android CI'
old="$RUNNER_TEMP/previous.apk"
new="$RUNNER_TEMP/candidate.apk"
test_apk="$RUNNER_TEMP/instrumentation.apk"
outputs=mobile/android/app/build/outputs/apk
sign_test() {
    "$signer" sign --ks "$keys" --ks-key-alias retention-test --ks-pass pass:android --out "$1" "$2"
    "$signer" verify "$1"
}
sign_test "$old" "previous/$outputs/release/app-release-unsigned.apk"
sign_test "$new" "candidate/$outputs/release/app-release-unsigned.apk"
sign_test "$test_apk" "candidate/$outputs/androidTest/debug/app-debug-androidTest.apk"

installed_hash() {
    local apk
    apk=$(adb shell pm path com.gaojiu.career | tr -d '\r')
    [[ "$apk" =~ ^package:/data/app/[^[:space:]]+/base\.apk$ ]] || return 1
    adb shell sha256sum "${apk#package:}" | awk '{print $1}'
}
run_trial() {
    assert_offline
    local phase="$1" nonce="$2" report="$RUNNER_TEMP/retention-$1.txt"
    adb shell am instrument -w -r -e phase "$phase" -e challenge "$nonce" \
        -e class com.gaojiu.career.OfflineJourneyTest#retainsSavedChoice \
        com.gaojiu.career.test/androidx.test.runner.AndroidJUnitRunner | tee "$report"
    grep -Fq 'OK (1 test)' "$report"
}
nonce1=$(openssl rand -hex 16)
nonce2=$(openssl rand -hex 16)
old_hash=$(sha256sum "$old" | awk '{print $1}')
new_hash=$(sha256sum "$new" | awk '{print $1}')
[[ "$old_hash" != "$new_hash" ]]
assert_offline
adb install "$old"
adb install "$test_apk"
old_device=$(installed_hash)
[[ "$old_device" == "$old_hash" ]]
run_trial old "$nonce1"
# Keep the actual app sandbox intact for the in-place update.
assert_offline
adb install -r "$new"
new_device=$(installed_hash)
[[ "$new_device" == "$new_hash" ]]
run_trial new "$nonce2"
mkdir "$RUNNER_TEMP/retention-proof"
node candidate/mobile/tests/retention-proof.mjs "$RUNNER_TEMP/retention-old.txt" "$RUNNER_TEMP/retention-new.txt" \
    "$nonce1" "$nonce2" "$old_hash" "$old_device" "$new_hash" "$new_device" "$RUNNER_TEMP/retention-proof/result.json"
