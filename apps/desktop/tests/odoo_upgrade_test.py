"""Unit tests with simulated database results. No network or Docker operations."""
import contextlib
import importlib.util
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

path = Path(__file__).resolve().parents[1] / "electron/servers/odoo-worker.py"
spec = importlib.util.spec_from_file_location("worker", path)
worker = importlib.util.module_from_spec(spec)
spec.loader.exec_module(worker)


class UpgradeTest(unittest.TestCase):
    def test_coverage(self):
        rows = "| base |Done | |\n| web |Nothing to do | |\n| sale |  | |"
        self.assertEqual(worker.coverage(rows), {"base", "web"})

    def test_versions(self):
        for source, target in [("18.0","20.0"), ("19.0","19.0"), ("17.0","18.0")]:
            with self.assertRaises(worker.Failure):
                worker.upgrade({"source":source, "target":target}, None)

    def test_modules(self):
        for row in ["addon|installed|18.0.1", "web|to upgrade|18.0.1", "web|installed|17.0.1"]:
            with patch.object(worker, "upgrade_query", return_value="base|installed|18.0.1\n"+row):
                with self.assertRaises(worker.Failure):
                    worker.validate_modules("db", {"base","web"}, "18.0")

    def test_external_result_mismatch(self):
        with tempfile.TemporaryDirectory() as tmp, contextlib.ExitStack() as stack:
            for name in ("upgrade_archive","pull","core_modules","docker","restore_database",
                         "verify_files","validate_modules","migration_db","identity_check","provision"):
                stack.enter_context(patch.object(worker, name))
            worker.identity_check.side_effect = ["first","different"]
            with self.assertRaisesRegex(worker.Failure,"company"):
                worker.upgrade({"id":"source","resultId":"result","source":"19.0","target":"20.0"},Path(tmp))
            worker.provision.assert_not_called()

    def test_uncovered_module_never_starts_migration(self):
        with tempfile.TemporaryDirectory() as tmp, contextlib.ExitStack() as stack:
            for name in ("upgrade_archive","engine","pull","core_modules","docker","restore_database",
                         "verify_files","validate_modules","migration_db","identity_check","migrate_copy","provision"):
                stack.enter_context(patch.object(worker, name))
            worker.engine.return_value = (Path(tmp), {"base"})
            worker.validate_modules.return_value = {"base","account"}
            with self.assertRaisesRegex(worker.Failure,"account"):
                worker.upgrade({"id":"source","resultId":None,"source":"18.0","target":"19.0"},Path(tmp))
            worker.migrate_copy.assert_not_called()
            worker.provision.assert_not_called()


if __name__ == "__main__":
    unittest.main()
