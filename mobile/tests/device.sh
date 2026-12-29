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
adb shell cmd connectivity airplane-mode enable
adb shell svc wifi disable
adb shell svc data disable
[[ "$(adb shell settings get global airplane_mode_on | tr -d '\r')" == 1 ]]
adb install "$candidate"
adb install "$test_apk"
# The disposable CI AVD starts at 320 x 640. Also cover the non-scrolling viewport.
[[ "$(adb shell getprop ro.kernel.qemu | tr -d '\r')" == 1 ]]
trap 'adb shell wm size reset' EXIT
adb shell wm size 375x860
adb shell wm size
adb shell am instrument -w -r com.gaojiu.career.test/androidx.test.runner.AndroidJUnitRunner | tee "$RUNNER_TEMP/gaojiu-android-test.txt"
grep -Fq 'OK (4 tests)' "$RUNNER_TEMP/gaojiu-android-test.txt"
grep -Fq 'WHU 107 law: native down and up retained the intended major after delayed history' "$RUNNER_TEMP/gaojiu-android-test.txt"
