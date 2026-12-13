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

    def test_asset_repair_with_nested_module_and_missing_stylesheet(self):
        key = str(uuid.uuid4())
        folder = "repo/om_account_asset"
        module = self.base / "extra-addons" / folder
        module.mkdir(parents=True)
        (module / "__manifest__.py").write_text("local")
        css = "static/src/scss/account_asset.scss"
        self.capture.return_value = "1"
        with self.assertRaisesRegex(w.Failure, "account_asset.scss"):
            w.asset_check("db", self.base / "extra-addons")
        with zipfile.ZipFile(self.store / (key + ".part"), "w") as z:
            z.writestr("manifest.json", '{"version":"19.0"}')
            z.writestr("dump.sql", "fixture")
            z.writestr("addons/" + folder + "/__manifest__.py", "backup")
            z.writestr("addons/" + folder + "/" + css, "restored")
        w.publish(key, "Saved")
        self.mock(w, "wait_ready", Mock())
        self.docker.return_value = "STUDIO_ASSETS_REBUILT"
        w.repair_assets(self.base, self.manifest, key)
        self.assertIn("/mnt/extra-addons/repo", w.config(self.base)["options"]["addons_path"])
        self.assertEqual((module / css).read_text(), "restored")
        self.assertEqual((module / "__manifest__.py").read_text(), "local")
        self.assertIn(b"/web/assets/%", self.docker.call_args.kwargs["data"])
        with self.assertRaises(w.Failure):
            w.recover_asset(self.base, self.manifest, key)

    def test_schedule_install_disable_and_failure(self):
        self.mock(w, "UNITS", self.root)
        self.mock(w, "SCHEDULES", self.root / "schedules")
        self.mock(w, "SYSTEMD_RUNTIME", self.root)
        self.mock(w.shutil, "which", Mock(return_value="systemctl"))
        self.mock(w, "run", Mock())
        settings = {"day": "Fri", "time": "22:05", "keep": 4}
        key = self.base.name
        w.save_schedule(self.base, settings, Path(w.__file__).read_text())
        timer = next(self.root.glob("*.timer"))
        self.assertIn("OnCalendar=Fri *-*-* 22:05:00 UTC", timer.read_text())
        script = (w.SCHEDULES / key / "worker.py").read_text()
        compile(script, "worker.py", "exec")
        self.assertIn("scheduled_run(" + repr(key) + ")", script)
        self.assertEqual(w.schedule_info(key), settings)
        with patch.object(w, "dispatch", side_effect=w.Failure("failed")), self.assertRaises(w.Failure):
            w.scheduled_run(key)
        self.assertEqual(w.schedule_info(key)["last"]["state"], "failed")
        w.save_schedule(self.base, None)
        self.assertFalse(timer.exists())
        self.assertIsNone(w.schedule_info(key))
        with self.assertRaises(w.Failure):
            w.calendar(dict(settings, time="24:00"))

    def test_rotate_only_matching_scheduled_archives(self):
        from contextlib import nullcontext

        self.mock(w, "lock", lambda _: nullcontext())
        keys = [str(uuid.uuid4()) for _ in range(5)]
        for i, key in enumerate(keys):
            w.atomic(
                self.store / (key + ".json"),
                {
                    "size": 1,
                    "created": str(i),
                    "id": key,
                    "instanceId": self.base.name if i else "other",
                    "scheduled": i != 1,
                },
            )
            (self.store / (key + ".zip")).write_bytes(b"x")
        w.rotate(self.base.name, 2, keys[-1])
        self.assertEqual({f.stem for f in self.store.glob("*.zip")}, set(keys) - {keys[2]})
        w.remove_archive(keys[1])
        self.assertFalse((self.store / (keys[1] + ".json")).exists())
        with self.assertRaises(w.Failure):
            w.confirm_delete({"id": keys[0], "confirm": "bad"})

    def test_delete_validates_mounts_and_stops_on_backup_failure(self):
        base = w.STUDIO / self.base.name
        base.mkdir(parents=True)
        key = base.name
        p = w.prefix(base)
        req = {"id": key, "confirm": key[:8], "finalBackup": True}
        m = dict(
            self.manifest, status="ready", applicationContainer=p + "-odoo", databaseContainer=p + "-db"
        )
        with self.assertRaises(w.Failure):
            w.delete_instance(self.base, m, req)
        a, b, c, d = [letter * 64 for letter in "abcd"]
        self.capture.return_value = a + " /" + p + "-odoo []"
        with self.assertRaisesRegex(w.Failure, "Unexpected instance volume"):
            w.delete_instance(base, m, req)
        self.docker.assert_not_called()
        app = [
            {"Destination": "/var/lib/odoo", "Name": p + "-data"},
            {"Destination": "/mnt/extra-addons", "Source": str(base / "extra-addons")},
            {"Destination": "/etc/odoo/odoo.conf", "Source": str(base / "odoo.conf")},
        ]
        db = [{"Destination": "/var/lib/postgresql/data", "Name": p + "-postgres"}]
        checks = [
            a + " /" + p + "-odoo " + json.dumps(app),
            a,
            "date",
            b + " /" + p + "-db " + json.dumps(db),
            b,
            "date",
            c + " " + p + "-access {}",
            d + " " + p + "-network {}",
        ]
        self.capture.side_effect = checks * 2 + [
            a + "\n" + b,
            c + "\n" + d,
            p + "-data\n" + p + "-postgres",
            "date",
            "date",
        ]
        self.mock(w, "save_schedule", Mock())
        self.mock(w, "backup", Mock(side_effect=w.Failure("no space")))
        with self.assertRaisesRegex(w.Failure, "no space"):
            w.delete_instance(base, m, req)
        self.docker.assert_not_called()
        w.delete_instance(base, m, dict(req, finalBackup=False))
        self.assertFalse(base.exists())
        self.docker.assert_any_call("container", "rm", a)
        self.docker.assert_any_call("volume", "rm", p + "-postgres")
        self.docker.assert_any_call("network", "rm", c)

    def test_timers_share_policy_and_reject_overlap(self):
        settings = {
            "day": "daily",
            "time": "01:30",
            "keep": 5,
            "additional": [{"day": "Fri", "time": "04:00"}],
        }
        self.assertEqual(w.times(settings), "*-*-* 01:30:00 UTC\nOnCalendar=Fri *-*-* 04:00:00 UTC")
        settings["additional"][0]["time"] = "01:30"
        with self.assertRaisesRegex(w.Failure, "Overlapping"):
            w.times(settings)

    def test_r2_destination_and_mirror_integrity(self):
        from contextlib import nullcontext

        self.mock(w, "lock", lambda _: nullcontext())
        self.mock(w, "R2", self.root / "r2")
        self.mock(w.shutil, "which", Mock(return_value="rclone"))
        command = self.mock(w, "run", Mock())
        creds = {
            "bucket": "example-backups",
            "account": "a" * 32,
            "access": "b" * 32,
            "secret": "c" * 64,
        }
        w.store_destination(self.base, creds)
        folder = w.R2 / self.base.name
        self.assertEqual((folder / "rclone.conf").stat().st_mode & 0o777, 0o600)
        self.assertEqual(w.destination(self.base.name), "example-backups")
        key = str(uuid.uuid4())
        (self.store / (key + ".zip")).write_bytes(b"zip")
        w.atomic(self.store / (key + ".json"), {"id": key, "instanceId": self.base.name, "size": 3})
        command.return_value = '{"Size":2}'
        with self.assertRaisesRegex(w.Failure, "Local ZIP saved"):
            w.mirror(self.base.name, key)
        self.assertNotIn("r2", w.metadata(key))
        command.return_value = '{"Size":3}'
        w.mirror(self.base.name, key)
        self.assertEqual(w.metadata(key)["r2"], creds["bucket"])
        self.assertNotIn(creds["secret"], repr(command.call_args_list))
        self.assertIn(
            "studio:example-backups/studio/" + self.base.name + "/" + key + ".zip",
            command.call_args.args[0],
        )
        with self.assertRaises(w.Failure):
            w.store_destination(self.base, dict(creds, account="bad\nendpoint=bad"))
        w.store_destination(self.base, None)
        self.assertFalse((folder / "rclone.conf").exists())

    def test_advanced_configuration_protects_secrets_and_infrastructure(self):
        self.capture.return_value = json.dumps(
            {
                "workers": "4",
                "limit_time_cpu": "60",
                "smtp_password": "PRIVATE",
                "proxy_access_token": "PRIVATE",
                "http_port": "8069",
            }
        )
        rows = w.options(self.base, self.manifest)
        self.assertNotIn("SECRET", json.dumps(rows))
        self.assertNotIn("PRIVATE", json.dumps(rows))
        for invalid in (
            {"workers": "-1"},
            {"smtp_password": "a\nadmin_passwd=x"},
            {"http_port": "9000"},
            {"db_password": "forbidden"},
        ):
            with self.assertRaises(w.Failure):
                w.apply_options(self.base, self.manifest, invalid)
        self.mock(w, "wait_ready", Mock())
        w.apply_options(self.base, self.manifest, {"limit_time_cpu": "90"})
        self.assertEqual(w.config(self.base)["options"]["limit_time_cpu"], "90")

    def test_master_password_and_log_redaction(self):
        import base64

        pw = "long fixture example"
        hashed = w.master_hash(pw)
        _, method, rounds, salt, checksum = hashed.split("$")
        self.assertEqual(method, "pbkdf2-sha512")

        def decode(s):
            return base64.b64decode(s.replace(".", "+") + "==")

        self.assertEqual(
            decode(checksum), hashlib.pbkdf2_hmac("sha512", pw.encode(), decode(salt), int(rounds))
        )

        def fake(*args, **kwargs):
            kwargs["stdout"].write(b"started\npassword=unsafe\nBearer token unsafe")
            return Mock(returncode=0)

        with patch.object(w.subprocess, "run", side_effect=fake):
            logs = w.instance_logs("app", 100)
            self.assertIn("started", logs)
            self.assertNotIn("unsafe", logs)
            with self.assertRaises(w.Failure):
                w.instance_logs("app", 1001)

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
