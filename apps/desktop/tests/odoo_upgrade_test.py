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
    def test_service_requires_explicit_authorization(self):
        options = dict(mode="test", consent=True, contract="M123456")
        req = dict(id="source", source="19.0", target="20.0", official=options)
        with patch.object(worker, "upgrade_archive") as archive:
            for change in [dict(resultId="another"), dict(source="18.0", target="19.0"),
                           dict(official=dict(options, consent=False)), dict(official=dict(options, mode="wipe"))]:
                with self.assertRaisesRegex(worker.Failure, "consent"):
                    worker.upgrade(dict(req, **change), None)
            archive.assert_not_called()

    def test_service_result(self):
        with tempfile.TemporaryDirectory() as tmp:
            exchange = Path(tmp) / "exchange"
            exchange.mkdir()
            files = Path(tmp) / "files"
            files.mkdir()
            (files / "original").touch()
            with self.assertRaisesRegex(worker.Failure, "No complete"):
                worker.official_result(exchange, files)
            dump = exchange / "updated.dump"
            dump.mkdir()
            (dump / "toc.dat").write_bytes(b"PGDMP")
            delta = exchange / "filestore" / "aa"
            delta.mkdir(parents=True)
            (delta / ("a" * 40)).write_bytes(b"added")
            self.assertEqual(worker.official_result(exchange, files), dump)
            self.assertTrue((files / "original").exists())
            self.assertEqual((files / "aa" / ("a" * 40)).read_bytes(), b"added")
            (delta / "bad").symlink_to(files)
            with self.assertRaisesRegex(worker.Failure, "Unsafe"):
                worker.official_result(exchange, files)

    def test_service_checks_target_before_provision(self):
        with tempfile.TemporaryDirectory() as tmp, contextlib.ExitStack() as stack:
            for name in ("upgrade_archive", "pull", "core_modules", "docker", "restore_database",
                         "verify_files", "validate_modules", "migration_db", "identity_check",
                         "official_upgrade", "provision", "engine"):
                stack.enter_context(patch.object(worker, name))
            worker.core_modules.return_value = worker.validate_modules.return_value = {"base", "web"}
            worker.identity_check.return_value = "same"
            req = dict(id="source", name="new", source="19.0", target="20.0",
                       official=dict(mode="test", consent=True, contract="M123456"))
            worker.upgrade(req, Path(tmp))
            worker.engine.assert_not_called()
            worker.official_upgrade.assert_called_once()
            self.assertEqual(worker.verify_files.call_count, 2)
            self.assertEqual(worker.validate_modules.call_args.args[2], "20.0")
            self.assertNotIn("official", worker.provision.call_args.args[0])
            self.assertTrue((Path(tmp) / "result/database.dump").exists())

    def test_sql_import_version(self):
        with tempfile.TemporaryDirectory() as tmp:
            stage = Path(tmp)
            dump = stage / "dump.sql"
            for header, expected in [
                (b"-- Dumped from database version 15.2\n", 16),
                (b"-- Dumped from database version 16.5\n-- Dumped by pg_dump version 17.4\n", 17),
                (b"SET transaction_timeout = 0;\r\n", 17),
                (b"-- Dumped by pg_dump version 18.1\n", 18),
            ]:
                dump.write_bytes(header)
                self.assertEqual(worker.dump_major(stage), expected)
            dump.write_bytes(b"-- Dumped by pg_dump version 19.1\n")
            with self.assertRaises(worker.Failure):
                worker.dump_major(stage)

    def test_custom_import_version_and_volume(self):
        with tempfile.TemporaryDirectory() as tmp:
            stage = Path(tmp)
            dump = stage / "database.dump"
            dump.write_bytes(b"PGDMP\x01\x0f\x00")
            self.assertEqual(worker.dump_major(stage), 16)
            dump.write_bytes(b"PGDMP\x01\x10\x00" + b"17.6")
            self.assertEqual(worker.dump_major(stage), 17)
            dump.write_bytes(b"PGDMP\x01\x10\x00" + b"18.2")
            self.assertEqual(worker.dump_major(stage), 18)
        self.assertEqual(worker.pg_mount(17), "/var/lib/postgresql/data")
        self.assertEqual(worker.pg_mount(18), "/var/lib/postgresql")

    def test_import_error_redaction(self):
        raw = b'psql:<stdin>:31: ERROR:  42704: unrecognized configuration parameter "transaction_timeout"\nSECRET'
        message = worker.import_failure("Source Odoo 18.0", 16, 3, raw)
        for expected in ("line 31", "42704", "PostgreSQL 17"):
            self.assertIn(expected, message)
        self.assertNotIn("SECRET", message)
        self.assertNotIn("SECRET", worker.import_failure("Restore", 17, 1, b"SECRET"))
        self.assertIn("storage", worker.import_failure("Restore", 17, 1, b"No space left on device"))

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

    def test_official_design_themes_only_for_18_to_19(self):
        themes = {"theme_common", "theme_anelusia", "theme_odoo_experts"}
        covered = {"base", "web", "website"}
        installed = covered | themes
        missing = worker.missing_coverage
        self.assertEqual(missing("18.0", "19.0", installed, covered, installed, installed), [])
        self.assertEqual(missing("19.0", "20.0", installed, covered, installed, installed),
                         sorted(themes))
        for image in ("old", "new"):
            partial = installed - {"theme_anelusia"}
            self.assertEqual(missing("18.0", "19.0", installed, covered,
                                     partial if image == "old" else installed,
                                     partial if image == "new" else installed), ["theme_anelusia"])
        unknown = installed | {"theme_custom", "account"}
        self.assertEqual(missing("18.0", "19.0", unknown, covered, unknown, unknown),
                         ["account", "theme_custom"])
        self.assertIn("theme_common", missing("18.0", "19.0", installed,
                                              covered - {"website"}, installed, installed))

    def test_upgrade_retains_themes_in_new_instance(self):
        with tempfile.TemporaryDirectory() as tmp, contextlib.ExitStack() as stack:
            for name in ("upgrade_archive","engine","pull","core_modules","docker","restore_database",
                         "verify_files","upgrade_query","migration_db","identity_check","migrate_copy","provision"):
                stack.enter_context(patch.object(worker, name))
            core = {"base", "web", "website"}
            installed = core | {"theme_common", "theme_anelusia", "theme_odoo_experts"}
            worker.engine.return_value = (Path(tmp), core)
            worker.core_modules.return_value = installed
            worker.identity_check.return_value = "same"
            def records(version, modules):
                return "\n".join(f"{m}|installed|{version}.1" for m in modules)
            req = {"id":"source","resultId":None,"source":"18.0","target":"19.0"}
            worker.upgrade_query.side_effect = [records("18.0", installed), records("19.0", core)]
            with self.assertRaisesRegex(worker.Failure, "modules missing"):
                worker.upgrade(req, Path(tmp))
            worker.provision.assert_not_called()
            worker.upgrade_query.side_effect = [records("18.0", installed), records("19.0", installed)]
            worker.upgrade(req, Path(tmp))
            worker.provision.assert_called_once()
            self.assertEqual(worker.provision.call_args.args[2], "19.0")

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
