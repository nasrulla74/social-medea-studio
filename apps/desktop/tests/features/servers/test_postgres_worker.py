"""Test the exact bundled PostgreSQL entry point using only local fixtures."""

import contextlib
import importlib.util
import json
import os
import tempfile
import unittest
import uuid
from pathlib import Path
from unittest.mock import Mock, patch


class PostgresTest(unittest.TestCase):
    def setUp(self):
        directory = Path(__file__).resolve().parents[3] / "electron/servers"
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.key = str(uuid.uuid4())
        self.root = Path(folder.name)
        self.base = self.root / self.key
        self.base.mkdir()
        self.record = self.base / "manifest.json"
        self.row = {"name": "testdb", "id": self.key, "state": "ready", "users": []}
        self.record.write_text(json.dumps(self.row))
        self.command = Mock(return_value="")
        self.capture = Mock(return_value=self.key + " running studio-pg-" + self.key + "-data")
        bundle = self.root / "bundle.py"
        bundle.write_text(
            (directory / "odoo-worker.py").read_text()
            + "\n"
            + (directory / "postgres-worker.py").read_text()
        )
        spec = importlib.util.spec_from_file_location("bundle", bundle)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        scope = vars(module)
        scope.update(
            PG_ROOT=self.root,
            SCHEDULES=self.root / "schedules",
            R2=self.root / "r2",
            lock=lambda _: contextlib.nullcontext(),
            private=lambda p: p,
            docker=self.command,
            capture=self.capture,
        )
        module.dispatch = module.postgres_handler(module)
        self.worker = scope
        for ctx in (
            patch.object(os, "geteuid", return_value=0),
            patch.object(os, "fchown"),
            patch.object(os, "umask"),
            patch.dict(os.environ),
            patch("signal.signal"),
            patch("subprocess.run", side_effect=AssertionError("external command")),
        ):
            ctx.start()
            self.addCleanup(ctx.stop)

    def run_op(self, op, **options):
        return self.worker["dispatch"](dict(op=op, id=self.key, **options))

    def test_scheduled_retention_and_checksum(self):
        def fake(*args, **kw):
            if "pg_dump" in args:
                kw["stdout"].write(b"fixture")

        self.command.side_effect = fake
        policy = self.worker["SCHEDULES"] / self.key
        policy.mkdir(parents=True)
        (policy / "settings.json").write_text('{"keep":1}')
        manual = self.run_op("backup")["id"]
        first = self.run_op("scheduled")["id"]
        latest = self.run_op("scheduled")["id"]
        folder = self.base / "backups"
        self.assertTrue((folder / (manual + ".dump")).exists())
        self.assertFalse((folder / (first + ".dump")).exists())
        self.assertEqual(self.run_op("download", backupId=latest)["size"], 7)
        (folder / (latest + ".dump")).write_bytes(b"corrupt")
        with self.assertRaisesRegex(self.worker["Failure"], "checksum"):
            self.run_op("restore", backupId=latest)

    def test_r2_retry_and_bucket_identity(self):
        def fake(*args, **kw):
            if "pg_dump" in args:
                kw["stdout"].write(b"fixture")

        self.command.side_effect = fake
        dest = self.worker["R2"] / self.key
        dest.mkdir(parents=True)
        (dest / "destination.json").write_text('{"bucket":"test-bucket"}')
        run = self.worker["run"] = Mock(return_value='{"Size":1}')
        with self.assertRaises(self.worker["Failure"]):
            self.run_op("backup")
        path = next((self.base / "backups").glob("*.dump"))
        run.return_value = '{"Size":7}'
        self.run_op("mirror", backupId=path.stem)
        self.assertIn(
            "studio:test-bucket/studio/postgres/" + self.key + "/" + path.name, run.call_args.args[0]
        )
        self.assertEqual(json.loads(path.with_suffix(".json").read_text())["r2"], "test-bucket")
        path.unlink()
        (dest / "destination.json").write_text('{"bucket":"other-bucket"}')
        with self.assertRaisesRegex(self.worker["Failure"], "original R2"):
            self.run_op("restore", backupId=path.stem)

    def test_managed_access(self):
        password = "private-example-123"
        self.run_op("access", username="owner", password=password, access="owner")
        self.assertNotIn(password, repr(self.command.call_args))
        self.assertIn(b"SCRAM-SHA-256", self.command.call_args.kwargs["data"])
        self.assertNotIn(password, self.record.read_text())
        self.run_op("access", username="owner", access="reader")
        self.assertIn(b"REASSIGN OWNED", self.command.call_args.kwargs["data"])
        self.run_op("suspend", username="owner")
        self.assertIn(b"pg_terminate_backend", self.command.call_args.kwargs["data"])
        self.assertFalse(json.loads(self.record.read_text())["users"][0]["enabled"])

    def test_rejects_unsafe_role_and_foreign_container(self):
        for user in ("postgres", "pg_admin", "bad';", "studio_owner"):
            with self.assertRaises(self.worker["Failure"]):
                self.run_op("access", username=user, access="reader", password="fixture-password")
        self.capture.return_value = "foreign running other-data"
        with self.assertRaises(self.worker["Failure"]):
            self.run_op("backup")
        self.command.assert_not_called()

    def test_rejects_unknown_setting(self):
        with self.assertRaises(self.worker["Failure"]):
            self.run_op("settings", settings={"archive_command": "invalid"})
        self.command.assert_not_called()


if __name__ == "__main__":
    unittest.main()
