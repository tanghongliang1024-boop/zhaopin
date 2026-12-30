"""Signed APK checks and application-state probe for a fresh CI emulator only."""
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys
from xml.etree import ElementTree

APP = "com.gaojiu.career"
CERT = "8729891def6f4b45329207e280844a556d5bb031f270e01588f7647ad8b1f40d"
# The old public asset and the locally verified signed candidate, by digest.
OLD = ("4.1.36", 38, "b7e55f3ad974ca1517b005c391a1c6f3440a27bef00d410ef50779a14f81c71a")
NEW = ("4.1.37", 39, "e8a0b8b1ce8228129c0b5028afcb7be8dc86cea10fdbec44a24ce169baa46382")


def require(ok, message):
    if not ok:
        raise ValueError(message)


def check_pair(old, new, marker):
    for state, (name, code, _) in [(old, OLD), (new, NEW)]:
        require(state["version"] == name, "version mismatch")
        require(state["code"] == code, "code mismatch")
        require(state["uid"] >= 10000 and state["uid"] == old["uid"], "uid mismatch")
        require(state["first"] and state["first"] == old["first"], "first installation changed")
        require(marker and state["marker"] == marker, "marker missing or changed")

    require(old["last"] and new["last"] > old["last"], "package update time did not advance")


def select_emulator(devices):
    require(len(devices) == 1 and re.fullmatch(r"emulator-[0-9]+\s+device", devices[0]),
            "one isolated emulator required")
    return devices[0].split()[0]


def run(*args, binary=False):
    result = subprocess.run(args, check=True, stdout=subprocess.PIPE, timeout=90)
    return result.stdout if binary else result.stdout.decode("utf-8").strip()


def foreground(activities):
    # A previous activity or a package sharing a suffix is not our live activity.
    records = re.findall(
        r"^\s*(topResumedActivity|mResumedActivity|ResumedActivity)\s*[:=]\s*(.+)$",
        activities, re.MULTILINE)
    for priority in ("topResumedActivity", "mResumedActivity", "ResumedActivity"):
        current = [row for field, row in records if field == priority]
        if current:
            package = re.escape(APP)
            component = rf"ActivityRecord\{{\S+\s+u\d+\s+{package}/(?:{package})?\.MainActivity(?=\s|\}})"
            return all(re.match(component, row) for row in current)
    return False


def dump_ui(shell, path, pid, last):
    try:
        shell("uiautomator", "dump", path)
    except subprocess.CalledProcessError as exc:
        if last or exc.returncode != 137 or shell("pidof", APP) != pid:
            raise
        if not foreground(shell("dumpsys", "activity", "activities")):
            raise
        print("uiautomator dump exited 137; app still resumed, discarding hierarchy", path, flush=True)
        return False
    return True


def apk(directory, version):
    return directory / ("gaojiu-v" + version + ".apk")


def verify_certificate(sign):
    blocks = re.findall(r"-----BEGIN CERTIFICATE-----(.+?)-----END CERTIFICATE-----", sign, re.S)
    digests = [hashlib.sha256(base64.b64decode("".join(b.split()), validate=True)).hexdigest()
               for b in blocks]
    require(digests == [CERT], f"signer mismatch: verified certificate SHA-256 {digests}")


def verify_build(file, build, tools):
    name, code, expected = build
    digest = hashlib.sha256(file.read_bytes()).hexdigest()
    require(digest == expected, "release digest mismatch")
    badging = run(tools / "aapt", "dump", "badging", file)
    require(badging.startswith(f"package: name='{APP}' versionCode='{code}' versionName='{name}' "),
            "package/version metadata mismatch")
    sign = run(tools / "apksigner", "verify", "--verbose", "--print-certs-pem", file)
    verify_certificate(sign)
    print(f"verified signed APK {name} ({code}), sha256={digest}, certificate={CERT}", flush=True)


def check_releases(directory):
    tools = Path(os.environ["ANDROID_HOME"]) / "build-tools/36.0.0"
    for build in (OLD, NEW):
        verify_build(apk(directory, build[0]), build, tools)
    try:
        verify_build(apk(directory, OLD[0]), NEW, tools)
    except ValueError as error:
        require(str(error) == "release digest mismatch", "wrong negative-control failure")
        print("negative control: old signed APK rejected as the upgrade target", flush=True)
    else:
        raise ValueError("accepted old APK as target")


def capture(pattern, value):
    found = re.search(pattern, value, re.MULTILINE)
    require(found, "missing evidence: " + pattern)
    return found.group(1)


def package_path(output):
    # Android 15 uses a randomized ~~.../ prefix above the package directory.
    match = re.fullmatch(r"package:(/data/app/(?:~~[-\w=+]+/)?" + re.escape(APP)
                         + r"-[-\w=+]+/base\.apk)", output, re.ASCII)
    require(match, "expected one base APK in target package path")
    return match.group(1)


def entry_controls(xml, width, height):
    # UIAutomator exposes the WebView registration anchor as a view and login as a button.
    expected = {"注册账号": "android.view.View", "登录": "android.widget.Button"}
    controls = {}
    for node in ElementTree.fromstring(xml).iter("node"):
        if node.get("package") != APP or node.get("visible-to-user", "true") != "true":
            continue
        if node.get("enabled") != "true" or node.get("clickable") != "true":
            continue
        labels = {node.get(attr, "").strip() for attr in ("text", "content-desc")} - {""}
        if len(labels) != 1:
            continue
        label = labels.pop()
        if expected.get(label) != node.get("class") or label not in expected:
            continue
        match = re.fullmatch(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", node.get("bounds", ""))
        if not match:
            continue
        x, y, right, bottom = map(int, match.groups())
        if not (0 <= x < right <= width and 0 <= y < bottom <= height):
            continue
        if label in controls:
            return {}
        controls[label] = {key: node.get(key) for key in ("package", "class", "enabled", "clickable")}
        controls[label]["bounds"] = [x, y, right, bottom]
    if controls.keys() != expected.keys():
        return {}
    ax, ay, ar, ab = controls["注册账号"]["bounds"]
    bx, by, br, bb = controls["登录"]["bounds"]
    if min(ar, br) > max(ax, bx) and min(ab, bb) > max(ay, by):
        return {}
    return controls


def login_ready(xml, width, height):
    return bool(entry_controls(xml, width, height))


def screen_size(png):
    require(png[:8] == b"\x89PNG\r\n\x1a\n" and png[12:16] == b"IHDR", "bad screen capture")
    width, height = int.from_bytes(png[16:20], "big"), int.from_bytes(png[20:24], "big")
    require(width > 0 and height > 0, "missing display size")
    return width, height


def test_emulator(directory):
    require(os.environ.get("GITHUB_ACTIONS") == "true" and os.environ.get("RUNNER_ENVIRONMENT") == "github-hosted"
            and os.environ.get("GITHUB_REPOSITORY") == "tanghongliang1024-boop/zhaopin", "hosted CI only")
    check_releases(directory)
    serial = select_emulator([s.strip() for s in run("adb", "devices").splitlines()[1:] if s.strip()])

    def adb(*args, **opts):
        return run("adb", "-s", serial, *args, **opts)

    def shell(*args):
        return adb("shell", *args)

    require(any(shell("getprop", name) == "1" for name in ("ro.kernel.qemu", "ro.boot.qemu")),
            "virtual device required")
    require(shell("getprop", "ro.build.version.sdk") == "35", "expected API 35")
    require(shell("am", "get-current-user") == "0", "requires disposable primary user")
    require(not shell("pm", "list", "packages", "--user", "0", APP), "expected fresh AVD")
    print("fresh isolated Android emulator, API 35", flush=True)
    shell("cmd", "connectivity", "airplane-mode", "enable")
    shell("svc", "wifi", "disable")
    shell("svc", "data", "disable")
    require(shell("settings", "get", "global", "airplane_mode_on") == "1", "requires airplane mode")

    evidence = directory / "upgrade-proof"
    evidence.mkdir(exist_ok=False)
    marker = secrets.token_hex(16)
    folder = f"/sdcard/Android/data/{APP}/files"
    marker_file = folder + "/upgrade-" + marker + ".txt"

    def probe(build, replace):
        name, code, digest = build
        source = apk(directory, name)
        print("install", "-r" if replace else "fresh", name, flush=True)
        output = adb("install", *(["-r"] if replace else []), source)
        require("Success" in output.splitlines(), "install failed: " + output)
        path = package_path(shell("pm", "path", APP))
        require(shell("sha256sum", path).split()[0] == digest, "installed APK digest mismatch")
        info = shell("dumpsys", "package", APP)
        uid = capture(r"^package:com\.gaojiu\.career uid:(\d+)$", shell("pm", "list", "packages", "-U", APP))
        state = dict(version=capture(r"^\s*versionName=(\S+)", info),
                     code=int(capture(r"^\s*versionCode=(\d+)", info)), uid=int(uid),
                     first=capture(r"^\s*firstInstallTime=(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)", info),
                     last=capture(r"^\s*lastUpdateTime=(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)", info),
                     sha256=digest)
        require((state["version"], state["code"]) == (name, code), "installed version mismatch")
        if replace:
            require(shell("cat", marker_file) == marker, "marker lost during install")
        print("installed package", json.dumps(state, sort_keys=True), flush=True)
        result = shell("am", "start", "-W", "-n", APP + "/.MainActivity")
        require("Status: ok" in result.splitlines(), "activity failed to launch")
        pid = shell("pidof", APP)
        require(pid.isdigit(), "missing process")
        # Wait for the login screen using actual rendered controls, with a finite attempt budget.
        tool_killed = False
        observations = 6
        for attempt in range(observations):
            xml_file = f"/data/local/tmp/gaojiu-ui-{code}-{attempt}.xml"
            if not dump_ui(shell, xml_file, pid, tool_killed or attempt + 1 == observations):
                tool_killed = True
                continue
            xml = adb("exec-out", "cat", xml_file, binary=True)
            screenshot = adb("exec-out", "screencap", "-p", binary=True)
            width, height = screen_size(screenshot)
            if login_ready(xml, width, height):
                state["display"] = [width, height]
                state["controls"] = entry_controls(xml, width, height)
                break
        else:
            (evidence / (name + "-failed.png")).write_bytes(adb("exec-out", "screencap", "-p", binary=True))
            # No raw XML, entered text, user data or unrelated views in the artifact.
            labels = ("注册账号", "登录")
            seen = [{key: node.get(key) for key in ("class", "clickable", "enabled", "bounds", "visible-to-user")}
                    for node in ElementTree.fromstring(xml).iter("node") if node.get("package") == APP
                    and any(node.get(attr) in labels for attr in ("text", "content-desc"))]
            raise ValueError("missing distinct login/register controls: " + json.dumps(seen))
        (evidence / (name + ".png")).write_bytes(screenshot)
        require(shell("pidof", APP) == pid, "process died or restarted")
        require(foreground(shell("dumpsys", "activity", "activities")),
                "target activity is not resumed")
        if not replace:
            shell("mkdir", "-p", folder)
            shell("echo", marker, ">", marker_file)
        state["marker"] = shell("cat", marker_file)
        require(state["marker"] == marker, "marker missing after launch")
        state["loginAndRegisterVisible"] = True
        print(json.dumps(state, sort_keys=True), flush=True)
        (evidence / (name + ".json")).write_text(json.dumps(state, indent=2))
        return state

    old = probe(OLD, False)
    new = probe(NEW, True)
    check_pair(old, new, marker)
    print("PASS: signed upgrade preserved UID, first installation and external app-specific file;"
          " both cold launches reached login and registration controls", flush=True)


if __name__ == "__main__":
    test_emulator(Path(os.environ["RUNNER_TEMP"]))
