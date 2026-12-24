"""Negative controls for the Android emulator upgrade acceptance probe."""
import unittest

from verify_update import check_pair, select_emulator, verify_certificate, CERT, package_path


class UpgradeTest(unittest.TestCase):
    def setUp(self):
        self.old = dict(version="4.1.17", code=19, uid=10147, first="2026-12-15 08:01:02", marker="retained", last="2026-12-15 08:01:02")
        self.new = dict(self.old, version="4.1.18", code=20, last="2026-12-15 08:02:02")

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
        for field, wrong in (("version", "4.1.17"), ("code", 19), ("uid", 10888),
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
