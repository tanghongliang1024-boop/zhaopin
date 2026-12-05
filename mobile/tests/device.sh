#!/usr/bin/env bash
set -euo pipefail
outputs=mobile/android/app/build/outputs/apk
signer=$(find "$ANDROID_HOME/build-tools" -name apksigner | sort -V | tail -1)
candidate="$RUNNER_TEMP/gaojiu-test.apk"
# The test and release APK need matching certificates for instrumentation.
"$signer" sign --ks "$HOME/.android/debug.keystore" --ks-key-alias androiddebugkey --ks-pass pass:android --out "$candidate" "$outputs/release/app-release-unsigned.apk"
adb shell cmd connectivity airplane-mode enable
adb shell svc wifi disable
adb shell svc data disable
[[ "$(adb shell settings get global airplane_mode_on | tr -d '\r')" == 1 ]]
adb install "$candidate"
adb install "$outputs/androidTest/debug/app-debug-androidTest.apk"
adb shell am instrument -w -r com.gaojiu.career.test/androidx.test.runner.AndroidJUnitRunner | tee "$RUNNER_TEMP/gaojiu-android-test.txt"
grep -Fq 'OK (2 tests)' "$RUNNER_TEMP/gaojiu-android-test.txt"
