"""Local filesystem fixtures only. No SSH, Docker or external services."""

import hashlib
import importlib.util
import json
import stat
import tempfile
import unittest
import uuid
import zipfile
from pathlib import Path
from unittest.mock import Mock, patch

spec = importlib.util.spec_from_file_location(
    "worker", Path(__file__).resolve().parents[3] / "electron/servers/odoo-worker.py"
)
w = importlib.util.module_from_spec(spec)
spec.loader.exec_module(w)


class InventoryTest(unittest.TestCase):
    def test_list_does_not_change_memory_limit(self):
        with (
            patch.object(w.os, "geteuid", return_value=0),
            patch.object(w.os, "umask"),
            patch.dict(w.os.environ),
            patch.object(w.resource, "setrlimit") as limits,
            patch.object(w, "inventory", return_value={}) as inventory,
        ):
            w.dispatch({"op": "list"})
            inventory.assert_called_once()
            limits.assert_not_called()

    def test_archive_limit_restored_after_exception(self):
        with (
            patch.object(w.resource, "getrlimit", return_value=(2 * w.GIB, 3 * w.GIB)),
            patch.object(w.resource, "setrlimit") as limits,
        ):
            with self.assertRaises(ValueError), w.archive_limit():
                raise ValueError()
            self.assertEqual(
                [call.args[1] for call in limits.call_args_list],
                [(w.GIB, 3 * w.GIB), (2 * w.GIB, 3 * w.GIB)],
            )

    def test_docker_error_does_not_return_raw_stderr(self):
        def fail(*args, **kwargs):
            kwargs["stderr"].write(b"pthread_create failed: SECRET")
            return Mock(returncode=2)

        with (
            patch.object(w.subprocess, "run", side_effect=fail),
            self.assertRaises(w.Failure) as raised,
        ):
            w.capture("ps", "-a")
        self.assertIn("thread limits", str(raised.exception))
        self.assertNotIn("SECRET", str(raised.exception))


class WorkerTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.store = self.root / "backups"
        self.store.mkdir()
        self.base = self.root / "orbit" / str(uuid.uuid4())
        self.base.mkdir(parents=True)
        (self.base / "extra-addons").mkdir()
        self.stage = self.root / "stage"
        self.stage.mkdir()
        self.archive = self.root / "archive.zip"
        self.mount = self.root / "orbit-test-data" / "_data"
        self.mount.mkdir(parents=True)
        self.manifest = {
            "name": "Example",
            "version": "19.0",
            "applicationContainer": "app",
            "databaseContainer": "db",
            "dataVolume": self.mount.parent.name,
            "httpPort": 8069,
            "websocketPort": 8072,
        }
        self.mock(w, "STORE", self.store)
        self.mock(w, "ORBIT", self.base.parent)
        self.mock(w, "STUDIO", self.root / "studio")
        self.mock(w, "private", lambda path: path)
        self.mock(w.os, "fchown", Mock())
        self.mock(w, "space", Mock())
        self.docker = self.mock(w, "docker", Mock())
        self.capture = self.mock(w, "capture", Mock())
        self.mock(w, "run", Mock(side_effect=AssertionError("no external commands allowed")))
        (self.base / "odoo.conf").write_text("[options]\nworkers = 2\ndb_password = SECRET\n")

    def mock(self, obj, key, value):
        p = patch.object(obj, key, value)
        self.addCleanup(p.stop)
        return p.start()

    def test_backups_available_without_docker(self):
        key = str(uuid.uuid4())
        (self.store / (key + ".json")).write_text(
            json.dumps({"id": key, "size": 3, "created": "today"})
        )
        (self.store / (key + ".zip")).write_bytes(b"zip")
        self.capture.side_effect = w.Failure("Docker daemon unavailable.")
        result = w.inventory()
        self.assertEqual(result["dockerWarning"], "Docker daemon unavailable.")
        self.assertEqual(result["backups"][0]["id"], key)

    def test_standard_zip(self):
        with zipfile.ZipFile(self.archive, "w") as z:
            z.writestr("manifest.json", '{"version":"16.0-2024"}')
            z.writestr("dump.sql", "COPY ...")
            z.writestr("filestore/ab/cd", "fixture")
            z.writestr("odoo.conf", "should not install")
        self.assertEqual(w.extract(self.archive, self.stage), "16.0")
        self.assertFalse((self.stage / "odoo.conf").exists())
        self.assertEqual((self.stage / "filestore/ab/cd").read_text(), "fixture")

    def test_orbit_zip(self):
        with zipfile.ZipFile(self.archive, "w") as z:
            z.writestr(
                "manifest.json",
                json.dumps(
                    {
                        "version": "17.0",
                        "format": "orbit-odoo-backup-v1",
                        "databaseSha256": hashlib.sha256(b"database").hexdigest(),
                    }
                ),
            )
            z.writestr("database.dump", "database")
            z.writestr("addons/custom/__manifest__.py", "{}")
            z.writestr("orbit-download.json", "{}")
        self.assertEqual(w.extract(self.archive, self.stage), "17.0")
        self.assertTrue((self.stage / "addons/custom/__manifest__.py").is_file())

    def test_traversal_links_and_unsupported_versions(self):
        link = zipfile.ZipInfo("addons/link")
        link.external_attr = (stat.S_IFLNK | 0o777) << 16
        for path in ["addons/../../escape", "/absolute", r"addons\secret", link]:
            with zipfile.ZipFile(self.archive, "w") as z:
                z.writestr("manifest.json", '{"version":"16.0"}')
                z.writestr("dump.sql", "data")
                z.writestr(path, "bad")
            with self.assertRaises(w.Failure):
                w.extract(self.archive, self.stage)
        self.assertFalse((self.root / "escape").exists())
        with self.assertRaises(w.Failure):
            w.version("15.0")

    def test_corrupt_archive(self):
        key = str(uuid.uuid4())
        part = self.store / (key + ".part")
        part.write_bytes(b"bad")
        with self.assertRaisesRegex(w.Failure, "checksum"):
            w.publish(key, "upload", "a" * 64)
        self.assertEqual(list(self.store.iterdir()), [])

    def test_backup_roundtrip(self):
        (self.mount / "filestore/odoo/ab").mkdir(parents=True)
        (self.mount / "filestore/odoo/ab/file").write_text("document")
        (self.base / "extra-addons/module").mkdir(parents=True)
        (self.base / "extra-addons/module/__init__.py").write_text("# module")
        self.capture.side_effect = [str(self.mount), "true", "100"]

        def execute(*args, **kwargs):
            if "pg_dump" in args:
                kwargs["stdout"].write(b"database")

        self.docker.side_effect = execute
        key = w.backup(self.base, self.manifest)["id"]
        archive = self.store / (key + ".zip")
        self.assertEqual(w.metadata(key)["sha256"], w.digest(archive))
        self.assertEqual(w.extract(archive, self.stage), "19.0")
        self.assertEqual((self.stage / "filestore/ab/file").read_text(), "document")
        self.assertEqual((self.stage / "addons/module/__init__.py").read_text(), "# module")
        self.assertNotIn("SECRET", zipfile.ZipFile(archive).read("manifest.json").decode())
        self.assertEqual(self.docker.call_args_list[-1].args, ("start", "app"))

    def test_snapshot_failure_resumes_running_application_only(self):
        for state in ["true", "false"]:
            self.capture.side_effect = [str(self.mount), state, "100"]
            self.docker.reset_mock()
            self.docker.side_effect = lambda *args, **kwargs: w.require(
                "pg_dump" not in args, "snapshot failed"
            )
            with self.assertRaisesRegex(w.Failure, "snapshot"):
                w.backup(self.base, self.manifest)
            self.assertEqual(
                "start" in [call.args[0] for call in self.docker.call_args_list], state == "true"
            )
            self.assertEqual(list(self.store.iterdir()), [])

    def test_filestore_verification(self):
        content = b"example file"
        checksum = hashlib.sha1(content).hexdigest()
        filename = checksum[:2] + "/" + checksum
        path = self.stage / filename
        path.parent.mkdir()
        path.write_bytes(content)

        def rows(*args, **kwargs):
            kwargs["stdout"].write((filename + "|" + checksum + "\n").encode())

        self.docker.side_effect = rows
        w.verify_files("db", self.stage)
        path.write_bytes(b"different")
        with self.assertRaisesRegex(w.Failure, "checksum"):
            w.verify_files("db", self.stage)
        path.unlink()
        with self.assertRaisesRegex(w.Failure, "Missing"):
            w.verify_files("db", self.stage)

    def test_restricted_sql(self):
        dump = self.stage / "dump.sql"
        dump.write_bytes(b"\\restrict ABC123\nselect 1;\n\\unrestrict ABC123\n")
        w.restrict_sql(dump)
        self.assertTrue(dump.read_bytes().startswith(b"\\restrict "))
        self.assertNotIn(b"ABC123", dump.read_bytes())
        self.assertIn(b"select 1;", dump.read_bytes())

    def test_configuration_rolls_back_on_health_failure(self):
        conf = self.base / "odoo.conf"
        old = conf.read_text()
        self.mock(w, "wait_ready", Mock(side_effect=[w.Failure("unhealthy"), None]))
        with self.assertRaisesRegex(w.Failure, "Previous settings restored"):
            w.configure(self.base, self.manifest, {"workers": 4})
        self.assertEqual(conf.read_text(), old)
        self.assertEqual(self.docker.call_count, 2)

    def test_route_and_conflicts(self):
        route = w.route("erp.example.org", self.manifest, True)
        self.assertIn("127.0.0.1:8069", route)
        self.assertIn("127.0.0.1:8072", route)
        self.assertIn("return 301 https://erp.example.org", route)
        with self.assertRaises(w.Failure):
            w.publish_domain(self.base, self.manifest, {"domain": "invalid;host"})

    def test_creation_with_mocked_docker(self):
        self.mock(w, "pull", Mock(side_effect=["odoo@digest", "postgres@digest"]))
        self.mock(w, "wait_ready", Mock())
        self.mock(w, "own_tree", Mock())
        self.mock(w, "available_ports", Mock(return_value=(8069, 8072)))
        w.STUDIO.mkdir()

        def capture(*args):
            if args[0] == "volume":
                path = self.root / args[-1] / "_data"
                path.mkdir(parents=True)
                return str(path)
            return "101"

        self.capture.side_effect = capture
        request = {"op": "create", "name": "ERP", "login": "admin@example.org", "password": "SECRET"}
        key = w.provision(request, self.stage, "19.0")["id"]
        config = w.instance(w.STUDIO / key)
        self.assertEqual(config["status"], "ready")
        self.assertNotIn("SECRET", json.dumps(config))
        args = [call.args for call in self.docker.call_args_list]
        self.assertNotIn("SECRET", str(args))
        self.assertIn("127.0.0.1:8069:8069", next(a for a in args if a[0] == "create"))
        self.assertIn(("network", "create", "--internal", w.prefix(w.STUDIO / key) + "-network"), args)
        self.capture.side_effect = None
        self.capture.return_value = config["applicationContainer"] + " running"
        result = w.inventory()
        self.assertEqual(result["instances"][0]["state"], "running")
        self.assertNotIn("db_password", json.dumps(result))


if __name__ == "__main__":
    unittest.main()
