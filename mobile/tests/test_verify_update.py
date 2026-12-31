"""Negative controls for the Android emulator upgrade acceptance probe."""
import unittest

from xml.etree import ElementTree

from verify_update import login_ready, check_pair, select_emulator, verify_certificate, CERT, package_path


class WorkflowBindings(unittest.TestCase):
    def workflow(self):
        from pathlib import Path
        root = Path(__file__).resolve().parents[2]
        return (root / ".github/workflows/verify-signed-upgrade.yml").read_text(encoding="utf-8")

    def test_draft_cache_and_public_checks_have_the_right_digests(self):
        from verify_update import OLD, NEW
        import re
        data = self.workflow()
        self.assertEqual(data.count("sha256sum --check --strict"), 3)
        checks = re.findall(r"(?m)^\s*echo '([a-f0-9]{64})  (gaojiu-v[\d.]+\.apk)' \| sha256sum --check --strict$", data)
        def line(build):
            return build[2], "gaojiu-v" + build[0] + ".apk"
        self.assertEqual(checks, [line(NEW), line(NEW), line(OLD)])
        self.assertIn("/releases/download/android-v" + OLD[0] + "/" + line(OLD)[1] + "'", data)
        self.assertIn("/releases/assets/975103980'", data)
        self.assertEqual(data.count("244653cd72f8aab1fc181ba532ddb01c21a3ac2859714690375b712d4f3ad5d7  gaojiu-v4.1.38.apk"), 2)
        self.assertEqual(NEW, ("4.1.38", 40, "244653cd72f8aab1fc181ba532ddb01c21a3ac2859714690375b712d4f3ad5d7"))
        self.assertEqual(data.count("path: .candidate/" + line(NEW)[1]), 2)

    def test_ci_checkout_includes_the_workflow_under_test(self):
        self.assertRegex(self.workflow(), r"sparse-checkout: \|\s+mobile/tests\s+\.github/workflows\s")


class HierarchyObservation(unittest.TestCase):
    def test_only_killed_tool_with_same_foreground_process_may_use_another_observation(self):
        import subprocess
        from verify_update import APP, dump_ui
        for status, pid, foreground, last, retry in [
            (137, "333", True, False, True), (137, "333", True, True, False),
            (137, "444", True, False, False), (137, "", True, False, False),
            (137, "333", False, False, False), (1, "333", True, False, False),
        ]:
            def shell(*args):
                if args[0] == "uiautomator":
                    raise subprocess.CalledProcessError(status, args)
                if args == ("pidof", APP):
                    return pid
                if args == ("dumpsys", "activity", "activities"):
                    return "ResumedActivity: ActivityRecord{1 u0 " + (APP if foreground else "other") + "/.MainActivity t18}"
                raise AssertionError(args)
            with self.subTest(status=status, pid=pid, foreground=foreground, last=last):
                if retry:
                    self.assertFalse(dump_ui(shell, "fresh.xml", "333", last))
                else:
                    with self.assertRaises(subprocess.CalledProcessError):
                        dump_ui(shell, "fresh.xml", "333", last)

    def test_require_current_activity_and_complete_component_on_killed_tool(self):
        import subprocess
        from verify_update import APP, dump_ui
        current = "mResumedActivity: ActivityRecord{1 u0 com.other/.Login t19}"
        target = "ActivityRecord{2 u0 " + APP + "/.MainActivity t18}"
        cases = [
            (current + "\n mLastResumedActivity: " + target, False),
            ("topResumedActivity=" + target.replace(APP, "other." + APP), False),
            ("ResumedActivity: " + target.replace(".MainActivity", ".MainActivityBackup"), False),
            ("topResumedActivity=" + target.replace(APP, "other") + "\n mResumedActivity: " + target, False),
            ("ResumedActivity: " + target, True), (" mResumedActivity: " + target, True),
            (" topResumedActivity=" + target.replace("/.", "/" + APP + "."), True),
        ]
        for activities, allowed in cases:
            def shell(*args):
                if args[0] == "uiautomator":
                    raise subprocess.CalledProcessError(137, args)
                if args == ("pidof", APP):
                    return "333"
                if args == ("dumpsys", "activity", "activities"):
                    return activities
                raise AssertionError(args)
            with self.subTest(activities=activities):
                if allowed:
                    self.assertFalse(dump_ui(shell, "now.xml", "333", False))
                else:
                    with self.assertRaises(subprocess.CalledProcessError):
                        dump_ui(shell, "now.xml", "333", False)

    def test_success_requires_new_hierarchy(self):
        from verify_update import dump_ui
        calls = []
        self.assertTrue(dump_ui(lambda *args: calls.append(args), "new.xml", "333", False))
        self.assertEqual(calls, [("uiautomator", "dump", "new.xml")])


class EntryControls(unittest.TestCase):
    # The shipped HTML uses an anchor for registration and a submit button for login.
    def setUp(self):
        self.root = ElementTree.Element("hierarchy")
        self.common = {"package": "com.gaojiu.career", "clickable": "true", "enabled": "true"}
        ElementTree.SubElement(self.root, "node", dict(self.common, text="注册或登录高就",
            clickable="false", bounds="[10,5][350,45]", **{"class": "android.widget.TextView"}))

    def register(self):
        return ElementTree.SubElement(self.root, "node", dict(self.common, bounds="[10,70][350,120]",
            **{"class": "android.view.View", "content-desc": "注册账号"}))

    def login(self):
        return ElementTree.SubElement(self.root, "node", dict(self.common, text="登录",
            bounds="[10,200][350,244]", **{"class": "android.widget.Button"}))

    def ready(self):
        return login_ready(ElementTree.tostring(self.root, encoding="utf-8"), 360, 640)

    def test_title_only_and_each_missing_control(self):
        with self.subTest("title"):
            self.assertFalse(self.ready())
        register = self.register()
        with self.subTest("only registration"):
            self.assertFalse(self.ready())
        self.root.remove(register)
        self.login()
        with self.subTest("only login"):
            self.assertFalse(self.ready())

    def test_each_control_must_be_visible_enabled_clickable_in_app(self):
        for key, value in [("visible-to-user", "false"), ("enabled", "false"), ("clickable", "false"),
                           ("package", "other.app"), ("class", "android.widget.TextView"),
                           ("bounds", "[1,1][1,22]"), ("bounds", "[22,1][2,33]"),
                           ("bounds", "[1,640][240,680]"), ("bounds", "[360,0][400,22]"),
                           ("bounds", "unknown")]:
            for operation in ["login", "register"]:
                with self.subTest(key=key, value=value, operation=operation):
                    nodes = {"login": self.login(), "register": self.register()}
                    nodes[operation].set(key, value)
                    try:
                        self.assertFalse(self.ready())
                    finally:
                        for node in nodes.values():
                            self.root.remove(node)

    def test_duplicate_or_overlapping_controls(self):
        self.register()
        self.login()
        extra = self.login()
        with self.subTest("duplicate"):
            self.assertFalse(self.ready())
        self.root.remove(extra)
        self.root[-1].set("bounds", "[10,70][350,120]")
        with self.subTest("overlap"):
            self.assertFalse(self.ready())

    def test_confusing_text_or_one_control_with_both_names(self):
        register = self.register()
        login = self.login()
        login.set("text", "已有账号登录")
        with self.subTest("not exact"):
            self.assertFalse(self.ready())
        self.root.remove(login)
        register.set("text", "登录")
        with self.subTest("one dual-labelled node"):
            self.assertFalse(self.ready())

    def test_two_distinct_real_controls(self):
        self.register()
        self.login()
        self.assertTrue(self.ready())


class UpgradeTest(unittest.TestCase):
    def setUp(self):
        self.old = dict(version="4.1.37", code=39, uid=10147, first="2026-12-15 08:01:02", marker="retained", last="2026-12-15 08:01:02")
        self.new = dict(self.old, version="4.1.38", code=40, last="2026-12-15 08:02:02")

    def test_same_application_with_new_version(self):
        check_pair(self.old, self.new, "retained")

    def test_unchanged_install_and_backwards_update_times_rejected(self):
        for value in [self.old["last"],"2026-12-15 07:53:00",""]:
            with self.subTest(value=value):
                with self.assertRaisesRegex(ValueError, "update time"):
                    check_pair(self.old, dict(self.new,last=value), "retained")

    def test_wrong_prior_application_must_fail(self):
        for field, wrong in [("code",15),("version","4.1.16"),("uid",9999),("marker","lost")]:
            with self.subTest(field=field):
                with self.assertRaisesRegex(ValueError, field):
                    check_pair(dict(self.old,**{field:wrong}), self.new, "retained")

    def test_wrong_candidates_must_fail(self):
        for field, wrong in (("version", "4.1.37"), ("code", 39), ("uid", 10888),
                             ("first", "2026-12-15 08:02:30"), ("marker", ""), ("marker", "wrong")):
            with self.subTest(field=field, wrong=wrong):
                with self.assertRaisesRegex(ValueError, field):
                    check_pair(self.old, dict(self.new, **{field: wrong}), "retained")

    def test_reject_matching_empty_markers_and_first_times(self):
        for field in ["marker", "first"]:
            with self.subTest(field=field):
                with self.assertRaisesRegex(ValueError, field):
                    check_pair(dict(self.old, **{field: ""}), dict(self.new, **{field: ""}), "retained")

    def test_reject_previous_apk_as_target_and_reverse_upgrade(self):
        with self.assertRaisesRegex(ValueError, "version"):
            check_pair(self.old, self.old, "retained")
        with self.assertRaisesRegex(ValueError, "version"):
            check_pair(self.new, self.old, "retained")

    def test_printed_digest_cannot_replace_certificate_bytes(self):
        fake = "Signer #1 certificate SHA-256 digest: " + CERT
        for pem in ["", "\n-----BEGIN CERTIFICATE-----\nYWJj\n-----END CERTIFICATE-----"]:
            with self.subTest(pem=pem):
                with self.assertRaisesRegex(ValueError, "signer"):
                    verify_certificate(fake + pem)

    def test_modern_staged_package_path(self):
        path = "/data/app/~~0a-ABC_123==/com.gaojiu.career-xyZ_09-abc==/base.apk"
        self.assertEqual(package_path("package:" + path), path)
        for path in ["/data/app/../base.apk", "/data/app/com.other-xyz/base.apk",
                     "/data/app/com.gaojiu.career-x/other.apk"]:
            with self.subTest(path=path):
                with self.assertRaisesRegex(ValueError, "package path"):
                    package_path("package:" + path)

    def test_only_one_android_emulator(self):
        self.assertEqual(select_emulator(["emulator-5554 device"]), "emulator-5554")
        for listing in [[], ["USB-device device"], ["emulator-5554 offline"],
                        ["emulator-5554 device", "USB-device device"],
                        ["emulator-5554 device", "emulator-5556 device"]]:
            with self.subTest(listing=listing):
                with self.assertRaisesRegex(ValueError, "emulator"):
                    select_emulator(listing)


if __name__ == "__main__":
    unittest.main()
