"""Offline regression tests for the production refresh runner (no source API calls)."""
from contextlib import redirect_stdout
from datetime import datetime, timedelta, timezone
import importlib.util
import io
import json
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location("job_refresh", ROOT / "scripts/refresh.py")
refresh = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(refresh)
START = datetime(2026, 12, 3, 0, 20, tzinfo=timezone(timedelta(hours=8)))
OLD = {"company": "公开测试单位", "unit": "公开测试单位", "title": "软件开发",
       "source": "https://www.iguopin.com/job/detail?id=101", "sourceStatus": "open"}
NEW = {**OLD, "title": "软件测试", "source": "https://www.iguopin.com/job/detail?id=102"}


class RefreshRunnerTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        # A test must never fall through to a real HTTP connection.
        self.network = patch.object(refresh, "urlopen", side_effect=AssertionError("Unexpected network"))
        self.network.start()
        self.addCleanup(self.network.stop)

    def layout(self, name="dist", role=OLD):
        static = self.root / name
        static.mkdir(parents=True, exist_ok=True)
        files = {
            "jobs.js": "window.RECRUITMENT=" + json.dumps([{"company": role["company"]}]) + ";",
            "positions.js": "window.POSITIONS=" + json.dumps([role]) + ";",
            "workbook.js": "// No additional synthetic roles.\n",
            "updates.js": '  const seed = {"version":"before","changes":[]};\n',
            "index.html": '<script src="./updates.js?v=local-before"></script>',
            "updates-data.json": '{"version":"before","changes":[]}',
            "updates-version.json": '{"version":"before"}',
        }
        for name, content in files.items():
            (static / name).write_text(content, encoding="utf-8")
        return static

    def manifest(self, directory):
        (self.root / ".openai").mkdir(exist_ok=True)
        (self.root / ".openai/hosting.json").write_text(
            json.dumps({"static": {"directory": directory}}), encoding="utf-8")

    def run_scan(self, scan=lambda ctx: None, start=START):
        clock = iter([start, start + timedelta(seconds=4)])
        with patch.object(refresh.importlib, "import_module", return_value=SimpleNamespace(scan=scan)), \
                patch.object(refresh, "datetime", SimpleNamespace(now=lambda zone: next(clock))), \
                redirect_stdout(io.StringIO()) as output:
            code = refresh.run(self.root, 2, "guopin")
        receipt = json.loads((self.root / "refresh/last-run.json").read_text(encoding="utf-8"))
        self.assertEqual(json.loads(output.getvalue()), receipt)
        return code, receipt

    def test_manifest_selects_dist_when_root_mirror_exists(self):
        mirror, static = self.layout("."), self.layout()
        self.manifest("dist")
        mirror_before = {p.name: p.read_bytes() for p in mirror.iterdir() if p.is_file()}
        with patch.object(refresh.importlib, "import_module", return_value=SimpleNamespace(scan=lambda ctx: ctx["emit"](NEW))), \
                redirect_stdout(io.StringIO()):
            code = refresh.run(self.root, 2, "guopin")
        self.assertEqual(code, 0)
        snapshot = json.loads((static / "updates-data.json").read_text(encoding="utf-8"))
        self.assertEqual([row["data"]["source"] for row in snapshot["changes"]], [NEW["source"]])
        receipt = json.loads((self.root / "refresh/last-run.json").read_text(encoding="utf-8"))
        self.assertEqual(receipt["staticDirectory"], "dist")
        self.assertEqual(mirror_before, {p.name: p.read_bytes() for p in mirror.iterdir() if p.is_file()})

    def test_configured_custom_directory_wins(self):
        self.layout(".")
        target = self.layout("public/assets")
        self.manifest("public/assets")
        code, receipt = self.run_scan(lambda ctx: ctx["emit"](NEW))
        self.assertEqual(code, 0)
        self.assertEqual(receipt["staticDirectory"], "public/assets")
        self.assertEqual(len(json.loads((target / "updates-data.json").read_text(encoding="utf-8"))["changes"]), 1)

    def test_legacy_root_layout_without_manifest(self):
        self.layout(".")
        code, receipt = self.run_scan()
        self.assertEqual(code, 0)
        self.assertEqual(receipt["staticDirectory"], ".")

    def test_legacy_dist_layout_without_manifest(self):
        self.layout()
        code, receipt = self.run_scan()
        self.assertEqual(code, 0)
        self.assertEqual(receipt["staticDirectory"], "dist")

    def test_invalid_configured_paths_fail_without_falling_back_or_writing_snapshot(self):
        static = self.layout(".")
        before = (static / "updates-data.json").read_bytes()
        for directory in ["missing", "../outside", "", "/outside", "C:\\outside", "C:outside", 42]:
            with self.subTest(directory=directory):
                self.manifest(directory)
                code, receipt = self.run_scan()
                self.assertEqual(code, 1)
                self.assertEqual(receipt["status"], "failed")
                self.assertTrue(receipt["errors"])
                self.assertIsNone(receipt["afterVersion"])
                self.assertEqual((static / "updates-data.json").read_bytes(), before)

    def test_incomplete_configured_directory_does_not_fall_back(self):
        self.layout(".")
        target = self.layout()
        (target / "positions.js").unlink()
        self.manifest("dist")
        code, receipt = self.run_scan()
        self.assertEqual(code, 1)
        self.assertEqual(receipt["status"], "failed")
        self.assertEqual(receipt["requests"], 0)
        self.assertEqual(json.loads((self.root / "updates-version.json").read_text())["version"], "before")

    def test_receipt_distinguishes_this_run_from_cumulative_changes_and_noop(self):
        static = self.layout()
        def scan(ctx):
            running = json.loads((self.root / "refresh/last-run.json").read_text())
            self.assertEqual(running["status"], "running")
            self.assertIsNone(running["finishedAt"])
            ctx["emit"]({**OLD, "sourceStatus": "closed"})
            ctx["emit"](NEW)
        code, first = self.run_scan(scan)
        self.assertEqual(code, 0)
        self.assertEqual(first["status"], "collected")
        self.assertEqual(first["startedAt"], "2026-12-03T00:20:00+08:00")
        self.assertEqual(first["finishedAt"], "2026-12-03T00:20:04+08:00")
        self.assertEqual(first["beforeVersion"], "before")
        self.assertEqual(first["changes"], {"added": 1, "updated": 1, "closed": 1, "reopened": 0})
        self.assertEqual(first["cumulative"], {"new": 1, "changedExisting": 1})
        self.assertEqual(first["publication"], {"status": "not_attempted"})
        self.assertTrue(first["snapshotSaved"])
        self.assertTrue(first["stateSaved"])
        first_bytes = (static / "updates-data.json").read_bytes()
        code, second = self.run_scan(scan, START + timedelta(days=1))
        self.assertEqual(code, 0)
        self.assertNotEqual(first["runId"], second["runId"])
        self.assertEqual(second["status"], "collected")
        self.assertEqual(second["changes"], {"added": 0, "updated": 0, "closed": 0, "reopened": 0})
        self.assertEqual(second["cumulative"], first["cumulative"])
        self.assertEqual(second["beforeVersion"], first["afterVersion"])
        self.assertEqual(second["afterVersion"], first["afterVersion"])
        self.assertEqual(first_bytes, (static / "updates-data.json").read_bytes())

    def test_reopening_and_reverting_patch_counts_as_this_run_update(self):
        self.layout()
        self.run_scan(lambda ctx: ctx["emit"]({**OLD, "sourceStatus": "closed"}))
        code, receipt = self.run_scan(lambda ctx: ctx["emit"](OLD))
        self.assertEqual(code, 0)
        self.assertEqual(receipt["changes"], {"added": 0, "updated": 1, "closed": 0, "reopened": 1})
        self.assertEqual(receipt["cumulative"], {"new": 0, "changedExisting": 0})

    def test_partial_source_failure_keeps_progress_and_explicit_failure_receipt(self):
        self.layout()
        def scan(ctx):
            ctx["state"]["page"] = 2
            ctx["emit"](NEW)
            raise ValueError("Synthetic second page malformed")
        code, receipt = self.run_scan(scan)
        self.assertEqual(code, 1)
        self.assertEqual(receipt["status"], "failed")
        self.assertEqual(receipt["errors"], ["guopin: ValueError Synthetic second page malformed"])
        self.assertEqual(receipt["changes"]["added"], 1)
        self.assertIsNotNone(receipt["afterVersion"])
        state = json.loads((self.root / "refresh/state.json").read_text())
        self.assertEqual(state["sources"]["guopin"]["page"], 2)
        self.assertEqual(receipt["publication"]["status"], "not_attempted")
        self.assertTrue(receipt["snapshotSaved"])
        self.assertTrue(receipt["stateSaved"])

    def test_only_source_failure_is_failed_even_if_unchanged_snapshot_is_saved(self):
        self.layout()
        def scan(ctx):
            raise TimeoutError("Synthetic source unavailable")
        code, receipt = self.run_scan(scan)
        self.assertEqual(code, 1)
        self.assertEqual(receipt["status"], "failed")
        self.assertEqual(receipt["errors"], ["guopin: TimeoutError Synthetic source unavailable"])
        self.assertEqual(receipt["changes"], {"added": 0, "updated": 0, "closed": 0, "reopened": 0})
        self.assertTrue(receipt["snapshotSaved"])
        self.assertTrue(receipt["stateSaved"])
        self.assertEqual(receipt["publication"], {"status": "not_attempted"})

    def test_snapshot_validation_failure_records_attempted_requests(self):
        static = self.layout()
        (static / "updates.js").write_text("// Missing seed\n")
        before = (static / "updates-data.json").read_bytes()
        def scan(ctx):
            ctx["request"]("https://example.org/public-synthetic-jobs")
            ctx["emit"](NEW)
        with patch.object(refresh, "urlopen", return_value=io.BytesIO(b"{}")), \
                patch.object(refresh.time, "sleep"):
            code, receipt = self.run_scan(scan)
        self.assertEqual(code, 1)
        self.assertEqual(receipt["status"], "failed")
        self.assertEqual(receipt["requests"], 1)
        self.assertIn("Expected exactly one embedded job snapshot", receipt["errors"][0])
        self.assertIsNone(receipt["afterVersion"])
        self.assertFalse(receipt["snapshotSaved"])
        self.assertFalse(receipt["stateSaved"])
        self.assertEqual(before, (static / "updates-data.json").read_bytes())


if __name__ == "__main__":
    unittest.main()
