"""PostgreSQL operations, bundled with the pinned-SSH worker helpers."""

import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import signal
import socket
import tempfile
import time
import uuid
from pathlib import Path

PG_ROOT = Path("/var/lib/social-medea/postgres")
ROLES = {"reader": "pg_read_all_data", "writer": "pg_write_all_data", "owner": "studio_owner"}
POLICY = {
    "connections": ("max_connections", 10, 500, ""),
    "buffers": ("shared_buffers", 16, 4096, "MB"),
    "timeout": ("statement_timeout", 0, 3600000, "ms"),
    "slow": ("log_min_duration_statement", -1, 3600000, "ms"),
}


def scram(password):
    salt = secrets.token_bytes(16)

    def enc(data):
        return base64.b64encode(data).decode()

    key = hashlib.pbkdf2_hmac("sha256", password.encode("ascii"), salt, 32768)
    stored = hashlib.sha256(hmac.digest(key, b"Client Key", "sha256")).digest()
    return (
        "SCRAM-SHA-256$32768:"
        + enc(salt)
        + "$"
        + enc(stored)
        + ":"
        + enc(hmac.digest(key, b"Server Key", "sha256"))
    )


def postgres_handler(w):
    require = w.require

    def safe(name):
        require(
            re.fullmatch("[a-z][a-z0-9_]{1,30}", name)
            and not name.startswith(("pg_", "studio_"))
            and name
            not in (
                "public",
                "postgres",
                "template0",
                "template1",
                "current_user",
                "session_user",
                "current_role",
            ),
            "Use a non-reserved lowercase identifier.",
        )
        return name

    def container(key):
        return "studio-pg-" + w.identifier(key)

    def sql(row, statement):
        return w.docker(
            "exec",
            "-i",
            container(row["id"]),
            "psql",
            "-X",
            "-qAt",
            "-v",
            "ON_ERROR_STOP=1",
            "-U",
            "postgres",
            "-d",
            safe(row["name"]),
            data=statement.encode(),
            stdout=None,
            message="PostgreSQL operation failed. Check names, role ownership and database logs.",
        )

    def wait(row):
        for _ in range(60):
            if w.docker(
                "exec",
                container(row["id"]),
                "pg_isready",
                "-h",
                "127.0.0.1",
                "-U",
                "postgres",
                "-d",
                row["name"],
                check=False,
            ):
                return
            time.sleep(1)
        raise w.Failure("PostgreSQL did not become ready. Check container logs.")

    def grant(row, req):
        name = safe(req["username"])
        current = next((u for u in row["users"] if u["username"] == name), None)
        require(
            current or (req["op"] != "suspend" and req.get("password")), "A new login needs a password."
        )
        commands = ["BEGIN"]
        if not current:
            commands.append(
                f'CREATE ROLE "{name}" NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION'
            )
        if req["op"] == "suspend":
            commands.append(f'ALTER ROLE "{name}" NOLOGIN')
        else:
            permission = req["access"]
            require(permission in ROLES, "Invalid access level.")
            if current:
                if current["access"] == "owner" and permission != "owner":
                    commands.append(f'REASSIGN OWNED BY "{name}" TO studio_owner')
                commands.append(
                    f'REVOKE pg_read_all_data, pg_write_all_data, studio_owner FROM "{name}"'
                )
            password = req.get("password")
            if password:
                require(
                    re.fullmatch("[!-~]{16,128}", password),
                    "Use 16–128 printable ASCII characters without spaces.",
                )
            suffix = " PASSWORD '" + scram(password) + "'" if password else ""
            commands.append(f'ALTER ROLE "{name}" LOGIN' + suffix)
            roles = (
                "pg_read_all_data"
                + (", pg_write_all_data" if permission != "reader" else "")
                + (", studio_owner" if permission == "owner" else "")
            )
            commands.append(f'GRANT {roles} TO "{name}"')
        commands.append("COMMIT")
        if current:
            commands.append(
                f"SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE usename='{name}'"
            )
        sql(row, ";\n".join(commands) + ";")
        if not current:
            current = {"username": name}
            row["users"].append(current)
        if req["op"] != "suspend":
            current["access"] = permission
        current["enabled"] = req["op"] != "suspend"

    def tune(row, settings):
        require(settings.keys() == POLICY.keys(), "Invalid database settings.")
        for key, (name, lo, hi, unit) in POLICY.items():
            value = settings[key]
            require(type(value) is int and lo <= value <= hi, "Invalid " + key)

        def apply(values):
            sql(
                row,
                "\n".join(
                    f"ALTER SYSTEM SET {name} = '{values[key]}{unit if values[key] > 0 else ''}';"
                    for key, (name, _, _, unit) in POLICY.items()
                ),
            )
            w.docker("restart", "--time", "60", container(row["id"]), timeout=120)
            wait(row)

        try:
            apply(settings)
        except (w.Failure, OSError):
            try:
                apply(row["settings"])
            except (w.Failure, OSError):
                raise w.Failure(
                    "PostgreSQL restart and rollback failed. Inspect the database on the host before retrying."
                )
            raise
        row["settings"] = settings

    def provision(req, restore=None):
        db = safe(req["name"])
        safe(req["username"])
        env = req["environment"]
        v = req["version"]
        require(
            v in ("16", "17") and env in ("development", "production"), "Unsupported database profile."
        )
        for path in PG_ROOT.glob("*/manifest.json"):
            old = w.read(path)
            require(
                (old["name"], old["environment"]) != (db, env),
                "Database already exists in this environment.",
            )
        # Reserve a persistent host port in Docker's binding instead of assigning a new port on restart.
        taken = {w.read(path)["port"] for path in PG_ROOT.glob("*/manifest.json")}
        port = None
        for candidate in range(15432, 16432):
            if candidate in taken:
                continue
            with socket.socket() as sock:
                try:
                    sock.bind(("127.0.0.1", candidate))
                except OSError:
                    continue
                port = candidate
                break
        require(port, "No available loopback PostgreSQL port.")
        image = w.pull("postgres:" + v)
        key = str(uuid.uuid4())
        name = container(key)
        base = PG_ROOT / key
        base.mkdir(mode=0o700)
        credentials = base / "init.env"
        w.atomic(
            credentials,
            "POSTGRES_PASSWORD="
            + secrets.token_hex(32)
            + "\nPOSTGRES_DB="
            + db
            + "\nPOSTGRES_INITDB_ARGS=--auth-host=scram-sha-256"
            + (" --data-checksums" if env == "production" else "")
            + "\n",
        )
        row = {
            "id": key,
            "name": db,
            "version": v,
            "environment": env,
            "users": [],
            "settings": {"connections": 100, "buffers": 128, "slow": -1, "timeout": 0},
            "port": port,
            "state": "initializing",
        }
        record = base / "manifest.json"
        w.atomic(record, row)
        try:
            w.docker("network", "create", name + "-net")
            w.docker(
                "run",
                "--network",
                name + "-net",
                "-d",
                "--name",
                name,
                "--label",
                "studio.postgres=" + key,
                "--env-file",
                str(credentials),
                "--restart",
                "unless-stopped",
                "--log-opt",
                "max-size=10m",
                "--log-opt",
                "max-file=3",
                "--security-opt",
                "no-new-privileges",
                "--shm-size",
                "256m",
                "-p",
                f"127.0.0.1:{port}:5432",
                "-v",
                name + "-data:/var/lib/postgresql/data",
                image,
            )
            binding = w.capture("port", name, "5432/tcp")
            require(re.fullmatch(r"127\.0\.0\.1:[0-9]+", binding), "Expected a private database port.")
            row["port"] = int(binding.split(":")[1])
            w.atomic(record, row)
            wait(row)
            sql(
                row,
                f"""BEGIN;
CREATE ROLE studio_owner NOLOGIN;
REVOKE CONNECT ON DATABASE postgres,template1 FROM PUBLIC;
REVOKE ALL ON DATABASE "{db}" FROM PUBLIC;
ALTER DATABASE "{db}" OWNER TO studio_owner;
GRANT CONNECT ON DATABASE "{db}" TO pg_read_all_data;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO studio_owner;
COMMIT;""",
            )
            grant(row, dict(req, access="owner"))
            if restore:
                with restore.open("rb") as src:
                    w.docker(
                        "exec",
                        "-i",
                        container(key),
                        "pg_restore",
                        "--no-privileges",
                        "--no-owner",
                        "--single-transaction",
                        "--exit-on-error",
                        "-U",
                        req["username"],
                        "-d",
                        db,
                        stdin=src,
                        timeout=5400,
                    )
            row["state"] = "ready"
            w.atomic(record, row)
            return {"id": key}
        except Exception:
            row["state"] = "failed"
            w.atomic(record, row)
            raise
        finally:
            credentials.unlink(missing_ok=True)

    def current(base):
        w.private(base)
        key = w.identifier(base.name)
        row = w.read(base / "manifest.json")
        require(row["id"] == key, "Mismatched PostgreSQL identity.")
        if row["state"] == "ready":
            name = container(key)
            info = w.capture(
                "inspect",
                "--format",
                '{{index .Config.Labels "studio.postgres"}} {{.State.Status}} {{range .Mounts}}{{if eq .Destination "/var/lib/postgresql/data"}}{{.Name}}{{end}}{{end}}',
                name,
            )
            label, status, volume = info.split(" ")
            require(label == key and volume == name + "-data", "Database identity or volume changed.")
            row["state"] = status
        return row

    def describe(base):
        row = current(base)
        size = sessions = 0
        if row["state"] == "running":
            try:
                size, sessions = map(
                    int,
                    sql(
                        row,
                        "SELECT pg_database_size(current_database()),count(*) FROM pg_stat_activity WHERE datname=current_database() AND pid<>pg_backend_pid();",
                    ).split("|"),
                )
            except (w.Failure, ValueError):
                row["state"] = "unavailable"
        backups = [
            dict(
                {k: info[k] for k in ("id", "created", "size", "scheduled", "r2") if k in info},
                local=path.with_suffix(".dump").exists(),
            )
            for path in (base / "backups").glob("*.json")
            for info in [w.read(path)]
        ]
        return dict(
            row,
            size=size,
            sessions=sessions,
            schedule=w.schedule_info(base.name),
            r2=w.destination(base.name),
            backups=sorted(backups, key=lambda b: b["created"], reverse=True),
        )

    def dump(base, row, scheduled=False):
        folder = base / "backups"
        folder.mkdir(mode=0o700, exist_ok=True)
        w.private(folder)
        key = str(uuid.uuid4())
        path = folder / (key + ".dump")
        name = container(row["id"])
        try:
            with path.open("xb") as out:
                w.docker(
                    "exec",
                    name,
                    "pg_dump",
                    "-Fc",
                    "-U",
                    "postgres",
                    "-d",
                    row["name"],
                    stdout=out,
                    timeout=3600,
                )
            with path.open("rb") as src:
                w.docker("exec", "-i", name, "pg_restore", "--list", stdin=src, timeout=600)
            w.atomic(
                path.with_suffix(".json"),
                {
                    "id": key,
                    "size": path.stat().st_size,
                    "sha256": w.digest(path),
                    "scheduled": scheduled,
                    "created": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                },
            )
        except Exception:
            path.unlink(missing_ok=True)
            raise
        if w.destination(base.name):
            mirror_pg(base, path)
        if scheduled:
            keep = w.schedule_info(base.name)["keep"]
            candidates = [
                (w.read(p), p)
                for p in folder.glob("*.json")
                if p.stem != key and p.with_suffix(".dump").exists()
            ]
            older = sorted(
                [(m["created"], p) for m, p in candidates if m.get("scheduled")], reverse=True
            )
            for _, p in older[keep - 1 :]:
                if w.destination(base.name) and not w.read(p).get("r2"):
                    continue
                p.with_suffix(".dump").unlink()
                if not w.read(p).get("r2"):
                    p.unlink()
        return {"id": key}

    def remote(base, path):
        bucket = w.destination(base.name)
        require(bucket, "Configure Cloudflare R2 first.")
        conf = w.private(w.R2 / base.name / "rclone.conf")
        return [
            "rclone",
            "--config",
            str(conf),
            "--retries",
            "2",
        ], "studio:" + bucket + "/studio/postgres/" + base.name + "/" + path.name

    def verify_dump(path, meta):
        require(
            w.private(path).stat().st_size == meta["size"] and w.digest(path) == meta["sha256"],
            "Backup checksum mismatch.",
        )

    def mirror_pg(base, path):
        meta = w.read(path.with_suffix(".json"))
        verify_dump(path, meta)
        cmd, target = remote(base, path)
        error = "Local dump retained. R2 upload or verification failed."
        w.run(
            [*cmd, "copyto", str(path), target, "--immutable", "--s3-chunk-size", "16M"],
            error,
            timeout=5400,
        )
        info = json.loads(w.run([*cmd, "lsjson", "--stat", target], error, stdout=None, timeout=90))
        require(info["Size"] == meta["size"], error)
        w.atomic(path.with_suffix(".json"), dict(meta, r2=w.destination(base.name)))

    def dispatch_pg(req):
        require(os.geteuid() == 0, "PostgreSQL management requires root SSH.")
        os.umask(0o077)
        os.environ["PATH"] = "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
        for k in list(os.environ):
            if k.startswith("DOCKER_"):
                os.environ.pop(k)
        op = req["op"]
        if op == "list":
            return [describe(p.parent) for p in sorted(PG_ROOT.glob("*/manifest.json"))]
        signal.signal(signal.SIGHUP, signal.SIG_IGN)
        if op == "create":
            PG_ROOT.mkdir(mode=0o700, parents=True, exist_ok=True)
            w.private(PG_ROOT)
            with w.lock("studio-create-postgres"):
                return provision(req)
        key = w.identifier(req["id"])
        base = PG_ROOT / key
        with w.lock(container(key)):
            w.private(base)
            row = w.read(base / "manifest.json")
            require(row["id"] == key, "Invalid database identity.")
            if op in ("download", "restore", "mirror"):
                path = base / "backups" / (w.identifier(req["backupId"]) + ".dump")
                meta = w.read(path.with_suffix(".json"))
                require(meta["id"] == req["backupId"], "Invalid database backup.")
                if op == "mirror":
                    mirror_pg(base, path)
                    return {"id": meta["id"]}
                if op == "download":
                    verify_dump(path, meta)
                    return {k: meta[k] for k in ("id", "created", "size", "sha256")}
                with tempfile.TemporaryDirectory(dir=base) as tmp:
                    if not path.exists():
                        require(
                            meta.get("r2") and meta["r2"] == w.destination(key),
                            "Reconnect the original R2 bucket.",
                        )
                        cmd, target = remote(base, path)
                        path = Path(tmp) / path.name
                        w.run([*cmd, "copyto", target, str(path)], "R2 download failed.", timeout=5400)
                    verify_dump(path, meta)
                    with w.lock("studio-create-postgres"):
                        return provision(
                            dict(req, version=row["version"], environment="development"), path
                        )
            if op == "schedule":
                w.save_schedule(base, req["settings"], req.get("source"), "postgres")
                return {"id": key}
            if op == "storage":
                w.store_destination(base, req["settings"])
                return {"id": key}
            row = current(base)
            require(row["state"] == "running", "Database must be running.")
            if op in ("backup", "scheduled"):
                return dump(base, row, op == "scheduled")
            if op == "settings":
                tune(row, req["settings"])
            elif op in ("access", "suspend"):
                grant(row, req)
            else:
                raise w.Failure("Unsupported PostgreSQL operation.")
            row["state"] = "ready"
            w.atomic(base / "manifest.json", row)
            return {"id": key}

    return dispatch_pg
