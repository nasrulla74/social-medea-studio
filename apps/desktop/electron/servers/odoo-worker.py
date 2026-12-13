"""Bundled Linux worker. Requests arrive on stdin through pinned SSH only."""

import base64
import configparser
import contextlib
import fcntl
import hashlib
import http.client
import io
import json
import os
import re
import resource
import secrets
import shutil
import signal
import socket
import ssl
import stat
import subprocess
import tempfile
import time
import uuid
import zipfile
from pathlib import Path

STUDIO = Path("/opt/social-medea/instances")
ORBIT = Path("/opt/orbit/instances")
STORE = Path("/var/lib/social-medea/backups")
GIB = 1024**3
DOCKER = ["docker", "--host", "unix:///var/run/docker.sock"]
NULL = subprocess.DEVNULL


class Failure(Exception):
    pass


def require(ok, message):
    if not ok:
        raise Failure(message)


def identifier(value):
    require(str(uuid.UUID(value)) == value, "Invalid identifier.")
    return value


def version(value):
    require(
        value in ("16.0", "17.0", "18.0", "19.0", "20.0"),
        "Backup requires a supported Odoo major version from 16 to 20.",
    )
    return value


def private(path):
    require(
        path.resolve() == path and path.stat().st_uid == 0 and not path.stat().st_mode & 0o022,
        "Unsafe managed path or permissions.",
    )
    return path


def atomic(path, data, mode=0o600, gid=0):
    fd, tmp = tempfile.mkstemp(dir=path.parent)
    try:
        with os.fdopen(fd, "w") as f:
            os.fchown(fd, 0, gid)
            os.fchmod(fd, mode)
            f.write(data if isinstance(data, str) else json.dumps(data))
            f.flush()
            os.fsync(fd)
        os.replace(tmp, path)
    finally:
        Path(tmp).unlink(missing_ok=True)


def read(path):
    require(private(path).stat().st_size <= 2**20, "Invalid metadata.")
    return json.loads(path.read_text())


def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def space(path, needed):
    require(shutil.disk_usage(path).free > needed + GIB, "Insufficient free disk space on server.")


def run(args, message, timeout=60, stdin=NULL, stdout=NULL, data=None, check=True):
    listing = args[: len(DOCKER) + 1] == [*DOCKER, "ps"]
    with tempfile.TemporaryFile() as output, tempfile.TemporaryFile() as errors:
        result = subprocess.run(
            args,
            check=False,
            stdin=None if data is not None else stdin,
            input=data,
            stdout=output if stdout is None else stdout,
            umask=0o022 if args[0] == "certbot" else -1,
            stderr=errors if listing else NULL,
            timeout=timeout,
        )
        if result.returncode:
            if check and listing:
                errors.seek(0)
                reason = errors.read(8192).lower()
                if b"permission denied" in reason:
                    raise Failure("Docker socket access denied. Check SSH account permissions.")
                if (
                    b"cannot connect" in reason
                    or b"connection refused" in reason
                    or b"no such file" in reason
                ):
                    raise Failure(
                        "Docker daemon unavailable. Check /var/run/docker.sock on the server."
                    )
                if any(
                    term in reason
                    for term in (
                        b"pthread_create",
                        b"out of memory",
                        b"cannot allocate",
                        b"failed to reserve",
                    )
                ):
                    raise Failure(
                        "Docker could not allocate resources. Check server memory and thread limits."
                    )
                raise Failure(
                    f"Docker container listing failed (exit {result.returncode}). Check Docker on the server."
                )
            if check:
                raise Failure(message)
            return None
        if stdout is None:
            require(output.tell() <= 4 * 1024**2, "Command response too large.")
            output.seek(0)
            return output.read().decode().strip()
        return True


def docker(*args, **options):
    return run(
        DOCKER + list(args), options.pop("message", "Docker operation failed: " + args[0]), **options
    )


def capture(*args):
    return docker(*args, stdout=None)


@contextlib.contextmanager
def lock(name):
    fd = os.open("/run/lock/" + name + ".lock", os.O_CREAT | os.O_WRONLY | os.O_NOFOLLOW, 0o600)
    try:
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise Failure("Another instance operation is in progress.")
        yield
    finally:
        os.close(fd)


def prefix(base):
    return ("orbit-" if base.parent == ORBIT else "sms-") + identifier(base.name).replace("-", "")[:16]


def instance(base):
    private(base.parent)
    private(base)
    m = read(base / "manifest.json")
    p = prefix(base)
    require(
        m["id"] == base.name
        and m["applicationContainer"] == p + "-odoo"
        and m["databaseContainer"] == p + "-db"
        and m["dataVolume"] == p + "-data"
        and all(
            type(m[key]) is int and 1024 <= m[key] <= 65535 for key in ("httpPort", "websocketPort")
        ),
        "Instance manifest does not match its containers.",
    )
    version(m["version"])
    return m


def config(base):
    cfg = configparser.ConfigParser(interpolation=None)
    cfg.read_string(private(base / "odoo.conf").read_text())
    return cfg


def settings(base):
    opts = config(base)["options"]
    values = {
        "workers": opts.getint("workers", 0),
        "cron": opts.getint("max_cron_threads", 1),
        "timeout": opts.getint("limit_time_real", 120),
        "log": opts.get("log_level", "info"),
    }
    if (
        0 <= values["workers"] <= 32
        and 0 <= values["cron"] <= 8
        and 30 <= values["timeout"] <= 3600
        and values["log"] in ("warn", "error", "info", "debug")
    ):
        return values


def domain_of(base):
    for path in (base / "studio-domain.json", base / "domain/settings.json"):
        if path.exists():
            return read(path).get("domain", "")
    return ""


def metadata(key):
    meta = read(STORE / (identifier(key) + ".json"))
    path = private(STORE / (key + ".zip"))
    require(meta["id"] == key and path.stat().st_size == meta["size"], "Backup metadata mismatch.")
    return meta


def inventory():
    result = {"instances": [], "backups": [], "skipped": 0}
    try:
        states = dict(
            line.split(" ", 1)
            for line in capture("ps", "-a", "--format", "{{.Names}} {{.State}}").splitlines()
        )
    except (Failure, OSError, subprocess.TimeoutExpired, ValueError) as error:
        states = {}
        result["dockerWarning"] = (
            str(error)
            if isinstance(error, Failure)
            else "Docker status unavailable. Check the Docker CLI and daemon on the server."
        )
    for root in (STUDIO, ORBIT):
        for manifest in root.glob("*/manifest.json"):
            base = manifest.parent
            try:
                m = instance(base)
                status = m.get("status")
                if status == "deleted":
                    continue
                state = (
                    states.get(
                        m["applicationContainer"], "unknown" if "dockerWarning" in result else "missing"
                    )
                    if status == "ready"
                    else status
                )
                result["instances"].append(
                    {
                        "id": base.name,
                        "name": m["name"][:100],
                        "version": m["version"],
                        "source": "Orbit" if root == ORBIT else "Studio",
                        "state": state or "unknown",
                        "port": m["httpPort"],
                        "schedule": schedule_info(base.name),
                        "domain": domain_of(base),
                        "settings": settings(base) if status == "ready" else None,
                    }
                )
            except (Failure, ValueError, KeyError, OSError, configparser.Error, TypeError):
                result["skipped"] += 1
    for file in STORE.glob("*.json"):
        try:
            result["backups"].append(metadata(file.stem))
        except (Failure, ValueError, KeyError, OSError):
            result["skipped"] += 1
    result["backups"].sort(key=lambda item: item["created"], reverse=True)
    return result


@contextlib.contextmanager
def archive_limit():
    # Bound ZIP central-directory decoding without limiting Docker's Go runtime.
    soft, hard = resource.getrlimit(resource.RLIMIT_AS)
    ceiling = GIB if soft == resource.RLIM_INFINITY else min(soft, GIB)
    resource.setrlimit(resource.RLIMIT_AS, (ceiling, hard))
    try:
        yield
    finally:
        resource.setrlimit(resource.RLIMIT_AS, (soft, hard))


def inspect_zip(archive):
    files = {}
    total = 0
    with zipfile.ZipFile(archive) as z:
        for item in z.infolist():
            name = item.filename.rstrip("/")
            kind = stat.S_IFMT(item.external_attr >> 16)
            require(
                name
                and "\\" not in name
                and not {"", ".", ".."}.intersection(name.split("/"))
                and kind in (0, stat.S_IFREG, stat.S_IFDIR)
                and not item.flag_bits & 1
                and name not in files,
                "Unsafe or duplicate ZIP entry.",
            )
            require(
                name
                in (
                    "manifest.json",
                    "database.dump",
                    "dump.sql",
                    "odoo.conf",
                    "repositories.json",
                    "orbit-download.json",
                    "addons",
                    "extra-addons",
                    "filestore",
                )
                or name.startswith(("filestore/", "addons/", "extra-addons/")),
                "Unsupported ZIP layout.",
            )
            files[name] = item
            total += item.file_size
            require(total <= 50 * GIB and len(files) <= 500000, "Backup exceeds extraction limits.")
        require(
            "manifest.json" in files
            and files["manifest.json"].file_size <= 8 * 1024**2
            and ("database.dump" in files) != ("dump.sql" in files),
            "Expected one Odoo database and manifest.json.",
        )
        require(
            not any(key.startswith("extra-addons/") for key in files)
            or not any(key.startswith("addons/") for key in files),
            "Duplicate addon roots.",
        )
        manifest = json.loads(z.read("manifest.json"))
        major = str(manifest.get("version") or manifest.get("major_version") or "").split(".")[0]
        v = version(major + ".0")
        require(
            not (
                "database.dump" in files
                and not re.fullmatch("[0-9a-f]{64}", manifest.get("databaseSha256", ""))
            ),
            "Missing database checksum.",
        )
        return v, total, any(p.startswith(("addons/", "extra-addons/")) for p in files), manifest


@archive_limit()
def publish(key, name, expected=None, *, instance_id=None, scheduled=False):
    path = private(STORE / (key + ".part"))
    try:
        require(0 < path.stat().st_size <= 20 * GIB, "Archive exceeds the 20 GiB limit.")
        sha = digest(path)
        require(not expected or sha == expected, "Upload checksum mismatch.")
        v, _, addons, _ = inspect_zip(path)
        with zipfile.ZipFile(path) as z:
            require(z.testzip() is None, "ZIP integrity check failed.")
        meta = {
            "id": key,
            "name": name[:100],
            "version": v,
            "created": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "size": path.stat().st_size,
            "sha256": sha,
            "addons": addons,
        }
        if instance_id:
            meta.update(instanceId=instance_id, scheduled=scheduled)
        os.replace(path, STORE / (key + ".zip"))
        atomic(STORE / (key + ".json"), meta)
        return {"id": key}
    finally:
        path.unlink(missing_ok=True)


def add_tree(z, directory, label):
    require(directory.resolve() == directory, "Unsafe backup source.")
    if not directory.exists():
        return
    for path in directory.rglob("*"):
        if ".git" in path.relative_to(directory).parts:
            continue
        require(
            not path.is_symlink() and (path.is_dir() or path.is_file()),
            "Unsupported link or special file in backup.",
        )
        if path.is_file():
            z.write(path, label + "/" + path.relative_to(directory).as_posix())


def verify_files(db, root):
    # Only query through the non-superuser, including on imported databases.
    query = """SELECT DISTINCT store_fname,coalesce(checksum,'') FROM ir_attachment
               WHERE store_fname IS NOT NULL AND store_fname <> '' AND type='binary'"""
    with tempfile.TemporaryFile() as files:
        docker(
            "exec",
            db,
            "psql",
            "-X",
            "-U",
            "odoo",
            "-d",
            "odoo",
            "-Atc",
            query,
            stdout=files,
            timeout=300,
            message="Could not verify attachment metadata.",
        )
        files.seek(0)
        for line in files:
            match = re.fullmatch(rb"([0-9a-f]{2}/[0-9a-f]{40})\|([0-9a-f]{40})?\n", line)
            require(match, "External or unsupported attachment storage detected.")
            path = root / match[1].decode()
            require(
                path.resolve() == path and path.is_file(), "Missing or unsafe filestore attachment."
            )
            if match[2]:
                h = hashlib.sha1()
                with path.open("rb") as f:
                    for chunk in iter(lambda: f.read(1024 * 1024), b""):
                        h.update(chunk)
                require(h.hexdigest() == match[2].decode(), "Filestore checksum mismatch.")


def backup(base, m, scheduled=False):
    key = str(uuid.uuid4())
    app, db = m["applicationContainer"], m["databaseContainer"]
    volume = Path(capture("volume", "inspect", "--format", "{{.Mountpoint}}", m["dataVolume"]))
    require(
        volume.is_absolute() and volume.is_dir() and volume.parent.name == m["dataVolume"],
        "Expected a local Docker data volume.",
    )
    require((base / "extra-addons").is_dir(), "Expected extra addons directory is missing.")
    running = capture("inspect", "--format", "{{.State.Running}}", app) == "true"
    path = STORE / (key + ".part")
    db_size = int(
        capture(
            "exec", db, "psql", "-U", "odoo", "-d", "odoo", "-Atc", "SELECT pg_database_size('odoo')"
        )
    )
    sources = (volume / "filestore/odoo", base / "extra-addons")
    sizes = sum(path.lstat().st_size for source in sources for path in source.rglob("*"))
    space(STORE, db_size * 2 + sizes)
    try:
        with tempfile.TemporaryDirectory(dir=STORE) as tmp:
            dump = Path(tmp) / "database.dump"
            try:
                if running:
                    docker("stop", "--time", "60", app, timeout=90)
                with dump.open("xb") as f:
                    docker(
                        "exec",
                        db,
                        "pg_dump",
                        "-U",
                        "postgres",
                        "-Fc",
                        "--no-owner",
                        "--no-acl",
                        "odoo",
                        stdout=f,
                        timeout=3600,
                        message="Database snapshot failed.",
                    )
                with dump.open("rb") as f:
                    docker("exec", "-i", db, "pg_restore", "--list", stdin=f, timeout=300)
                verify_files(db, volume / "filestore/odoo")
                space(STORE, dump.stat().st_size)
                with zipfile.ZipFile(path, "x", zipfile.ZIP_DEFLATED, compresslevel=1) as z:
                    add_tree(z, volume / "filestore/odoo", "filestore")
                    add_tree(z, base / "extra-addons", "addons")
                    z.write(dump, "database.dump", compress_type=zipfile.ZIP_STORED)
                    z.writestr(
                        "manifest.json",
                        json.dumps(
                            {
                                "format": "studio-v1",
                                "version": m["version"],
                                "databaseSha256": digest(dump),
                                "settings": settings(base),
                            }
                        ),
                    )
            finally:
                if running:
                    docker(
                        "start", app, message="Odoo could not resume. Check the container immediately."
                    )
        return publish(key, m["name"], instance_id=base.name, scheduled=scheduled)
    finally:
        path.unlink(missing_ok=True)


@archive_limit()
def extract(archive, stage):
    v, total, _, manifest = inspect_zip(archive)
    space(stage, total)
    with zipfile.ZipFile(archive) as z:
        for item in z.infolist():
            name = item.filename
            if item.is_dir() or not (
                name in ("database.dump", "dump.sql")
                or name.startswith(("filestore/", "addons/", "extra-addons/"))
            ):
                continue
            # Only database and data files. Never install archived configs, paths or permissions.
            dest = stage / re.sub(r"^extra-addons/", "addons/", name)
            require(stage in dest.resolve().parents, "Unsafe destination.")
            dest.parent.mkdir(parents=True, exist_ok=True)
            with z.open(item) as source, dest.open("xb") as target:
                shutil.copyfileobj(source, target, length=1024 * 1024)
    dump = stage / "database.dump"
    if dump.exists():
        require(digest(dump) == manifest["databaseSha256"], "Database checksum mismatch.")
    return v


def pull(tag):
    docker(
        "pull",
        tag,
        timeout=1200,
        message="Cannot pull official " + tag + ". Check tag availability and registry access.",
    )
    refs = json.loads(capture("image", "inspect", "--format", "{{json .RepoDigests}}", tag))
    for ref in refs:
        if re.fullmatch(r"(?:docker.io/library/)?" + tag.split(":")[0] + r"@sha256:[0-9a-f]{64}", ref):
            return ref
    raise Failure("Cannot pin official image digest.")


def wait_ready(port):
    for _ in range(60):
        conn = http.client.HTTPConnection("127.0.0.1", port, timeout=3)
        try:
            conn.request("GET", "/web/login?db=odoo")
            if conn.getresponse().status == 200:
                return
        except (OSError, http.client.HTTPException):
            pass
        finally:
            conn.close()
        time.sleep(2)
    raise Failure("Odoo login health check failed. Check container logs.")


def available_ports():
    ports = []
    for port in range(8069, 10000):
        with socket.socket() as s:
            try:
                s.bind(("127.0.0.1", port))
                ports.append(port)
                if len(ports) == 2:
                    return ports
            except OSError:
                continue
    raise Failure("Two free loopback ports are required.")


def own_tree(path, uid, gid):
    from itertools import chain

    for entry in chain([path], path.rglob("*")):
        os.chown(entry, uid, gid)
        entry.chmod(0o750 if entry.is_dir() else 0o640)


def restrict_sql(dump):
    # Replace pg_dump's optional psql key with an unpredictable one before parsing.
    # Requires patched PostgreSQL 16.10+ clients. An older psql fails closed.
    safe = dump.with_suffix(".restricted")
    with dump.open("rb") as source, safe.open("xb") as target:
        target.write(b"\\restrict " + secrets.token_hex(32).encode() + b"\n")
        for line in iter(lambda: source.readline(16 * 1024 * 1024 + 1), b""):
            require(len(line) <= 16 * 1024 * 1024, "SQL dump contains an oversized line.")
            if not re.fullmatch(rb"\\(?:un)?restrict [A-Za-z0-9]+\r?\n?", line):
                target.write(line)
    os.replace(safe, dump)


def restore_database(stage, db, v):
    dump = stage / "database.dump"
    # Both formats run as the restricted db owner, never as postgres.
    if dump.exists():
        args = ["pg_restore", "--no-owner", "--no-acl", "--exit-on-error"]
    else:
        dump = stage / "dump.sql"
        restrict_sql(dump)
        args = ["psql", "-X", "-v", "ON_ERROR_STOP=1"]
    with dump.open("rb") as f:
        docker(
            "exec",
            "-i",
            "--user",
            "65534:65534",
            db,
            *args,
            "-U",
            "odoo",
            "-d",
            "odoo",
            stdin=f,
            timeout=3600,
            message="Database import failed. Check dump and PostgreSQL compatibility.",
        )
    installed = capture(
        "exec",
        db,
        "psql",
        "-U",
        "odoo",
        "-d",
        "odoo",
        "-Atc",
        "SELECT latest_version FROM ir_module_module WHERE name='base' AND state='installed'",
    )
    require(
        installed.startswith(v + "."), "Restored database does not match the selected Odoo version."
    )


def provision(req, stage, v):
    space(STUDIO, 9 * GIB)
    image = pull("odoo:" + version(v))
    pg = pull("postgres:16")
    key = str(uuid.uuid4())
    base = STUDIO / key
    p = prefix(base)
    app, db, network, access = p + "-odoo", p + "-db", p + "-network", p + "-access"
    data, pgdata = p + "-data", p + "-postgres"
    http_port, ws_port = available_ports()
    restoring = req["op"] == "restore"
    uid, gid = [
        int(capture("run", "--rm", "--network", "none", "--entrypoint", "id", image, flag, "odoo"))
        for flag in ("-u", "-g")
    ]
    require(uid > 0 and gid > 0, "Expected a non-root Odoo image.")
    base.mkdir(mode=0o700)
    manifest = {
        "id": key,
        "name": req["name"],
        "version": v,
        "applicationContainer": app,
        "databaseContainer": db,
        "dataVolume": data,
        "httpPort": http_port,
        "websocketPort": ws_port,
        "status": "installing",
        "odooDigest": image,
        "postgresDigest": pg,
    }
    record = base / "manifest.json"
    atomic(record, manifest)
    started = []
    try:
        password = secrets.token_hex(32)
        atomic(base / "postgres.env", "POSTGRES_PASSWORD=" + secrets.token_hex(32) + "\n")
        conf = base / "odoo.conf"
        atomic(
            conf,
            f"""[options]
admin_passwd = {secrets.token_hex(32)}
db_host = {db}
db_port = 5432
db_user = odoo
db_password = {password}
db_name = odoo
dbfilter = ^odoo$
list_db = False
data_dir = /var/lib/odoo
addons_path = {addon_paths(stage / "addons") if (stage / "addons").is_dir() else "/mnt/extra-addons"}
http_interface = 0.0.0.0
http_port = 8069
workers = 2
max_cron_threads = {0 if restoring else 1}
proxy_mode = False
limit_time_real = 120
log_level = info
""",
            0o640,
            gid,
        )
        addons = base / "extra-addons"
        if (stage / "addons").is_dir():
            shutil.move(str(stage / "addons"), addons)
        else:
            addons.mkdir()
        own_tree(addons, uid, gid)
        docker("network", "create", "--internal", network)
        docker("network", "create", access)
        for volume in (data, pgdata):
            docker("volume", "create", volume)
        mount = Path(capture("volume", "inspect", "--format", "{{.Mountpoint}}", data))
        require(
            mount.is_absolute() and mount.parent.name == data and mount.is_dir(),
            "Unsupported Docker volume path.",
        )
        if (stage / "filestore").is_dir():
            (mount / "filestore").mkdir()
            shutil.move(str(stage / "filestore"), mount / "filestore/odoo")
        own_tree(mount, uid, gid)
        policy = ["--restart", "unless-stopped", "--log-opt", "max-size=10m", "--log-opt", "max-file=3"]
        docker(
            "run",
            "-d",
            "--name",
            db,
            "--network",
            network,
            *policy,
            "--env-file",
            str(base / "postgres.env"),
            "-v",
            pgdata + ":/var/lib/postgresql/data",
            pg,
        )
        started.append(db)
        for _ in range(90):
            if docker("exec", db, "pg_isready", "-h", "127.0.0.1", "-U", "postgres", check=False):
                break
            time.sleep(1)
        else:
            raise Failure("PostgreSQL startup timed out.")
        sql = (
            "CREATE ROLE odoo LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD '"
            + password
            + "';\nCREATE DATABASE odoo OWNER odoo;\n"
        )
        docker("exec", "-i", db, "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", data=sql.encode())
        mounts = [
            "-v",
            str(conf) + ":/etc/odoo/odoo.conf:ro",
            "-v",
            data + ":/var/lib/odoo",
            "-v",
            str(addons) + ":/mnt/extra-addons:ro",
            "--security-opt",
            "no-new-privileges",
            "--cap-drop",
            "ALL",
            "--entrypoint",
            "odoo",
            image,
        ]
        if restoring:
            restore_database(stage, db, v)
            verify_files(db, mount / "filestore/odoo")
        else:
            init = ["run", "--rm", "-i", "--network", network, *mounts]
            opts = ["-c", "/etc/odoo/odoo.conf", "-d", "odoo", "--no-http"]
            docker(
                *init,
                *opts,
                "-i",
                "base",
                "--without-demo" if v in ("19.0", "20.0") else "--without-demo=all",
                "--stop-after-init",
                timeout=900,
                message="Odoo initialization failed.",
            )
            values = {"login": req["login"], "password": req["password"]}
            script = "env.ref('base.user_admin').write(" + repr(values) + ")\nenv.cr.commit()\n"
            docker(
                *init, "shell", *opts, data=script.encode(), timeout=180, message="Admin setup failed."
            )
        docker(
            "create",
            "--name",
            app,
            "--network",
            access,
            *policy,
            "-p",
            f"127.0.0.1:{http_port}:8069",
            "-p",
            f"127.0.0.1:{ws_port}:8072",
            *mounts,
            "-c",
            "/etc/odoo/odoo.conf",
        )
        docker("network", "connect", network, app)
        started.append(app)
        docker("start", app)
        wait_ready(http_port)
        manifest["status"] = "ready"
        atomic(record, manifest)
        return {"id": key}
    except Exception:
        for container in reversed(started):
            docker("stop", container, check=False)
        atomic(record, dict(manifest, status="failed"))
        raise


def configure(base, m, updates, rebuild=False):
    path = base / "odoo.conf"
    cfg = config(base)
    old, gid = path.read_text(), path.stat().st_gid
    cfg["options"].update({key: str(value) for key, value in updates.items()})
    output = io.StringIO()
    cfg.write(output)
    atomic(base / "odoo.conf.previous", old)

    def apply(text):
        atomic(path, text, 0o640, gid)
        docker("restart", "--time", "60", m["applicationContainer"], timeout=120)
        wait_ready(m["httpPort"])

    try:
        apply(output.getvalue())
        if rebuild:
            rebuild_assets(m["applicationContainer"])
    except (Failure, OSError, subprocess.SubprocessError):
        try:
            apply(old)
        except (Failure, OSError, subprocess.SubprocessError):
            raise Failure("Odoo restart failed after rollback. Check the instance immediately.")
        raise Failure("New settings failed the health check. Previous settings restored.")


def route(domain, m, tls):
    challenge = """location ^~ /.well-known/acme-challenge/ { root /var/lib/social-medea/acme; }"""
    http = f"server {{\n listen 80;\n server_name {domain};\n {challenge}\n"
    if not tls:
        return http + " location / { return 404; }\n}\n"
    return (
        http
        + f" location / {{ return 301 https://{domain}$request_uri; }}\n}}\n"
        + """
server {
 listen 443 ssl;
 server_name @HOST@;
 ssl_certificate /etc/letsencrypt/live/@HOST@/fullchain.pem;
 ssl_certificate_key /etc/letsencrypt/live/@HOST@/privkey.pem;
 ssl_protocols TLSv1.2 TLSv1.3;
 client_max_body_size 128m;
 proxy_read_timeout 720s;
 proxy_send_timeout 720s;
 location ^~ /web/database { return 404; }
 location / {
    proxy_set_header Host @HOST@;
    proxy_set_header X-Forwarded-Host @HOST@;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-Proto https;
    proxy_pass http://127.0.0.1:@HTTP@;
 }
 location ~ ^/(websocket|longpolling)(/|$) {
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host @HOST@;
    proxy_set_header X-Forwarded-Host @HOST@;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto https;
    proxy_pass http://127.0.0.1:@WS@;
 }
}
""".replace("@HOST@", domain)
        .replace("@HTTP@", str(m["httpPort"]))
        .replace("@WS@", str(m["websocketPort"]))
    )


def check_https(domain):
    # Verify the local virtual host with the real public certificate and SNI.
    ctx = ssl.create_default_context()
    for _ in range(10):
        connection = http.client.HTTPSConnection(domain, timeout=5, context=ctx)
        try:
            with socket.create_connection(("127.0.0.1", 443), timeout=5) as raw:
                connection.sock = ctx.wrap_socket(raw, server_hostname=domain)
                connection.request("GET", "/web/login?db=odoo")
                if connection.getresponse().status == 200:
                    return
        except (OSError, http.client.HTTPException):
            pass
        finally:
            connection.close()
        time.sleep(1)
    raise Failure("HTTPS login health check failed. Check Nginx and certificate configuration.")


def publish_domain(base, m, req):
    domain = req["domain"]
    require(
        re.fullmatch(r"(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}", domain),
        "Invalid domain.",
    )
    require(not domain_of(base), "An existing domain is already configured. No changes made.")
    require(
        config(base)["options"].getint("workers", 0) > 0,
        "Set at least one Odoo worker before publishing.",
    )
    require(
        shutil.which("certbot") and shutil.which("nginx"),
        "Install Nginx and Certbot on the server first.",
    )
    current = run(["nginx", "-T"], "Check the existing Nginx configuration.", stdout=None)
    require(
        "include /etc/nginx/conf.d/*.conf;" in " ".join(current.split()),
        "Expected Nginx to include /etc/nginx/conf.d/*.conf.",
    )
    for names in re.findall(r"\bserver_name\s+([^;]+);", current.lower()):
        for name in names.split():
            require(
                name != domain
                and not (name.startswith(("*.", ".")) and domain.endswith(name.lstrip("*"))),
                "A matching Nginx domain already exists.",
            )
    try:
        socket.getaddrinfo(domain, 80)
    except socket.gaierror:
        raise Failure("Set the domain DNS records before publishing.")
    site = Path("/etc/nginx/conf.d") / ("studio-" + base.name + ".conf")
    require(not site.exists() and not site.is_symlink(), "Existing site file will not be overwritten.")
    webroot = Path("/var/lib/social-medea/acme")
    webroot.mkdir(exist_ok=True)
    private(webroot).chmod(0o755)
    private(webroot.parent).chmod(0o711)
    challenge = webroot / ".well-known" / "acme-challenge"
    challenge.mkdir(parents=True, exist_ok=True)
    private(challenge.parent).chmod(0o755)
    private(challenge).chmod(0o755)

    def reload_nginx():
        run(["nginx", "-t"], "Nginx validation failed.")
        run(["systemctl", "reload", "nginx"], "Nginx reload failed.")

    old_proxy = config(base)["options"].getboolean("proxy_mode", False)
    changed = False
    try:
        atomic(site, route(domain, m, False), 0o644)
        reload_nginx()
        run(
            [
                "certbot",
                "certonly",
                "--non-interactive",
                "--agree-tos",
                "--email",
                req["email"],
                "--webroot",
                "-w",
                str(webroot),
                "--cert-name",
                domain,
                "-d",
                domain,
                "--keep-until-expiring",
                "--deploy-hook",
                "nginx -t && systemctl reload nginx",
            ],
            "Certificate request failed. Verify public DNS, ports 80/443 and Certbot logs.",
            timeout=300,
        )
        if not old_proxy:
            configure(base, m, {"proxy_mode": True})
            changed = True
        atomic(site, route(domain, m, True), 0o644)
        reload_nginx()
        check_https(domain)
        atomic(base / "studio-domain.json", {"domain": domain})
    except Exception:
        site.unlink(missing_ok=True)
        reload_nginx()
        if changed:
            configure(base, m, {"proxy_mode": False})
        raise


def addon_index(root):
    """Map module names to their actual parent directories without importing addon code."""
    require(root.is_dir() and root.resolve() == root, "Unsafe or missing extra addons folder.")
    found = {}
    for folder, dirs, files in os.walk(root):
        path = Path(folder)
        dirs[:] = sorted(d for d in dirs if not d.startswith(".") and d != "__pycache__")
        if "__manifest__.py" not in files or path == root:
            continue
        dirs.clear()
        relative = path.relative_to(root)
        require(
            path.resolve() == path
            and all(re.fullmatch(r"[A-Za-z0-9_. -]+", part) for part in relative.parts),
            "Unsafe addon path. Check repository directory names.",
        )
        require(path.name not in found, "Duplicate addon found: " + path.name[:80])
        found[path.name] = path
    return found


def addon_paths(root, existing=""):
    paths = [p.strip() for p in existing.split(",") if p.strip()]
    paths.append("/mnt/extra-addons")
    for module in addon_index(root).values():
        paths.append(str(Path("/mnt/extra-addons") / module.parent.relative_to(root)))
    return ",".join(dict.fromkeys(paths))


def asset_check(db, root):
    installed = capture(
        "exec",
        db,
        "psql",
        "-X",
        "-U",
        "odoo",
        "-d",
        "odoo",
        "-Atc",
        "SELECT 1 FROM ir_module_module WHERE name='om_account_asset' AND state='installed'",
    )
    if installed != "1":
        return
    module = addon_index(root).get("om_account_asset")
    require(
        module and (module / "static/src/scss/account_asset.scss").is_file(),
        "om_account_asset is installed but account_asset.scss is missing. Select a trusted backup containing the matching addon.",
    )


def recover_asset(base, m, key):
    meta = metadata(key)
    require(
        meta["version"] == m["version"] and meta["addons"],
        "Choose a backup with addons for this Odoo version.",
    )
    archive = STORE / (key + ".zip")
    require(digest(archive) == meta["sha256"], "Backup checksum mismatch.")
    root = base / "extra-addons"
    previous = addon_index(root).get("om_account_asset")
    stylesheet = Path("static/src/scss/account_asset.scss")
    target = previous / stylesheet if previous else root / "om_account_asset"
    require(
        target.resolve() == target and not target.exists() and not target.is_symlink(),
        "File already present or unsafe. Try repair with installed files only.",
    )
    with tempfile.TemporaryDirectory(dir=base) as temp:
        stage = Path(temp)
        require(
            extract(archive, stage) == m["version"] and (stage / "addons").is_dir(),
            "Incompatible addon backup.",
        )
        module = addon_index(stage / "addons").get("om_account_asset")
        require(
            module and (module / "static/src/scss/account_asset.scss").is_file(),
            "Backup lacks om_account_asset or its stylesheet.",
        )
        uid, gid = root.stat().st_uid, root.stat().st_gid
        if previous:
            for parent in reversed(target.parents):
                if previous in parent.parents and not parent.exists():
                    parent.mkdir()
                    os.chown(parent, uid, gid)
                    parent.chmod(0o750)
            module = module / stylesheet
        own_tree(module, uid, gid)
        os.rename(module, target)
    return target


def rebuild_assets(app):
    # Invalidate generated bundles through the ORM, never arbitrary uploaded attachments.
    script = b"""bundles = env['ir.attachment'].sudo().search([('url','=like','/web/assets/%'),('res_model','=','ir.ui.view'),('mimetype','in',['text/css','application/javascript','text/javascript'])])
bundles.unlink()
env.cr.commit()
print('STUDIO_ASSETS_REBUILT')
"""
    result = docker(
        "exec",
        "-i",
        "--user",
        "odoo",
        app,
        "odoo",
        "shell",
        "-c",
        "/etc/odoo/odoo.conf",
        "-d",
        "odoo",
        "--no-http",
        stdout=None,
        data=script,
        timeout=300,
        message="Asset rebuild failed. Check Odoo logs and addon dependencies.",
    )
    require("STUDIO_ASSETS_REBUILT" in result, "Odoo did not confirm the asset rebuild.")


def repair_assets(base, m, backup_id):
    root = base / "extra-addons"
    current = config(base)["options"].get("addons_path", "")
    added = recover_asset(base, m, backup_id) if backup_id else None
    try:
        paths = addon_paths(root, current)
        asset_check(m["databaseContainer"], root)
        configure(base, m, {"addons_path": paths}, rebuild=True)
    except Exception:
        if added:
            os.rename(added, base / ("unused-addon-" + uuid.uuid4().hex))
        raise


SYSTEMD_RUNTIME = Path("/run/systemd/system")
UNITS = Path("/etc/systemd/system")
SCHEDULES = Path("/var/lib/social-medea/schedules")


def remove_archive(key):
    identifier(key)
    with lock("studio-archive-" + key):
        metadata(key)
        zip_path = STORE / (key + ".zip")
        pending = STORE / (key + ".deleting")
        os.rename(zip_path, pending)
        try:
            (STORE / (key + ".json")).unlink()
        except OSError:
            os.rename(pending, zip_path)
            raise
        pending.unlink()


def rotate(key, keep, latest):
    candidates = []
    for path in STORE.glob("*.json"):
        meta = read(path)
        if meta.get("scheduled") is True and meta.get("instanceId") == key and path.stem != latest:
            require(meta["id"] == path.stem, "Backup identifier mismatch.")
            candidates.append((meta["created"], path.stem))
    for _, old in sorted(candidates, reverse=True)[keep - 1 :]:
        remove_archive(old)


def schedule_info(key):
    folder = SCHEDULES / identifier(key)
    if not (folder / "settings.json").is_file():
        return None
    settings = read(folder / "settings.json")
    if (folder / "result.json").exists():
        settings["last"] = read(folder / "result.json")
    return settings


def calendar(settings):
    time_value = settings["time"]
    day = settings["day"]
    require(
        re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", time_value)
        and day in ("daily", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")
        and type(settings["keep"]) is int
        and 1 <= settings["keep"] <= 90,
        "Invalid UTC backup schedule.",
    )
    return ("" if day == "daily" else day + " ") + "*-*-* " + time_value + ":00 UTC"


def save_schedule(base, settings, source=None):
    key = identifier(base.name)
    folder = SCHEDULES / key
    name = "studio-odoo-" + key
    service, timer = UNITS / (name + ".service"), UNITS / (name + ".timer")
    marker = "# Social Medea backup " + key + "\n"
    require(not folder.is_symlink(), "Invalid scheduler path.")
    if settings is None and not folder.exists() and not timer.exists() and not service.exists():
        return
    require(
        shutil.which("systemctl") and SYSTEMD_RUNTIME.is_dir(), "Scheduled backups require systemd."
    )
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    private(folder)
    for unit in (service, timer):
        require(
            not unit.is_symlink()
            and (not unit.exists() or private(unit).read_text().startswith(marker)),
            "Unmanaged systemd unit. Refusing to replace it.",
        )
    runner, config_file = folder / "worker.py", folder / "settings.json"
    files = (runner, config_file, service, timer)
    previous = {f: private(f).read_text() if f.exists() else None for f in files}
    message = "Unable to update the systemd backup timer. Check systemctl."

    def ctl(*args):
        run(["systemctl", *args], message)

    if settings is not None:
        when = calendar(settings)
        require(
            source and source.startswith('"""Bundled Linux worker.'), "Missing bundled backup program."
        )
    try:
        if timer.exists():
            ctl("disable", "--now", timer.name)
        if settings is None:
            for f in files:
                f.unlink(missing_ok=True)
        else:
            atomic(runner, source + "\nscheduled_run(" + repr(key) + ")\n")
            atomic(config_file, settings)
            atomic(
                service,
                marker
                + f"""[Unit]
Description=Odoo backup {key}
After=docker.service
[Service]
Type=oneshot
UMask=0077
ExecStart=/usr/bin/python3 -I {runner}
TimeoutStartSec=infinity
""",
                0o644,
            )
            atomic(
                timer,
                marker
                + f"""[Unit]
Description=Odoo backup timer {key}
[Timer]
OnCalendar={when}
Persistent=false
AccuracySec=1min
[Install]
WantedBy=timers.target
""",
                0o644,
            )
        ctl("daemon-reload")
        if settings is not None:
            ctl("enable", "--now", timer.name)
            ctl("is-active", "--quiet", timer.name)
    except Exception:
        if timer.exists():
            run(["systemctl", "disable", "--now", timer.name], message, check=False)
        for f, content in previous.items():
            if content is None:
                f.unlink(missing_ok=True)
            else:
                atomic(f, content, 0o644 if f in (timer, service) else 0o600)
        ctl("daemon-reload")
        if previous[timer]:
            ctl("enable", "--now", timer.name)
        raise


def scheduled_run(key):
    folder = private(SCHEDULES / identifier(key))

    def report(status):
        atomic(
            folder / "result.json",
            {"state": status, "at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())},
        )

    try:
        report("running")
        dispatch({"op": "scheduled", "id": key})
        report("success")
    except Exception:
        report("failed")
        raise


def confirm_delete(req):
    key = identifier(req["id"])
    require(req.get("confirm") == key[:8], "Type the first eight characters of the selected ID.")


def deletion_plan(base, m):
    p = prefix(base)
    containers = {}
    volumes = {}
    networks = {}
    for name, volume, destination in (
        (m["applicationContainer"], p + "-data", "/var/lib/odoo"),
        (m["databaseContainer"], p + "-postgres", "/var/lib/postgresql/data"),
    ):
        info = capture("container", "inspect", "--format", "{{.Id}} {{.Name}} {{json .Mounts}}", name)
        cid, actual, mounts = info.split(" ", 2)
        require(
            re.fullmatch("[a-f0-9]{64}", cid) and actual == "/" + name, "Container identity mismatch."
        )
        sources = {
            mount["Destination"]: mount.get("Name") or mount["Source"] for mount in json.loads(mounts)
        }
        require(sources.get(destination) == volume, "Unexpected instance volume.")
        if name == m["applicationContainer"]:
            require(
                sources.get("/mnt/extra-addons") == str(base / "extra-addons")
                and sources.get("/etc/odoo/odoo.conf") == str(base / "odoo.conf"),
                "Unexpected instance configuration mounts.",
            )
        require(
            capture("ps", "-aq", "--no-trunc", "--filter", "volume=" + volume) == cid,
            "Shared or missing instance volume.",
        )
        containers[name] = cid
        volumes[volume] = capture("volume", "inspect", "--format", "{{.CreatedAt}}", volume)
    for name in (p + "-access", p + "-network"):
        nid, actual, members = capture(
            "network", "inspect", "--format", "{{.Id}} {{.Name}} {{json .Containers}}", name
        ).split(" ", 2)
        require(
            actual == name
            and re.fullmatch("[a-f0-9]{64}", nid)
            and set(json.loads(members) or {}) <= set(containers.values()),
            "Shared or unexpected instance network.",
        )
        networks[name] = nid
    return {"containers": containers, "volumes": volumes, "networks": networks}


def remove_site(base, m):
    domain = domain_of(base)
    site = Path("/etc/nginx/conf.d") / ("studio-" + base.name + ".conf")
    if not site.exists() and not site.is_symlink():
        require(not domain or m["status"] == "deleting", "Expected Nginx route is missing.")
        return
    require(
        domain and private(site).read_text() == route(domain, m, True),
        "Modified Nginx route. Review it before deleting.",
    )
    site.unlink()
    try:
        run(["nginx", "-t"], "Nginx validation failed.")
        run(["systemctl", "reload", "nginx"], "Nginx reload failed.")
    except Exception:
        atomic(site, route(domain, m, True), 0o644)
        raise


def delete_instance(base, m, req):
    confirm_delete(req)
    require(
        base.parent == STUDIO and m["status"] in ("ready", "deleting"),
        "Only provisioned Studio instances can be deleted here.",
    )
    mountpoints = (line.split()[4] for line in Path("/proc/self/mountinfo").read_text().splitlines())
    require(
        shutil.rmtree.avoids_symlink_attacks
        and not any(path == str(base) or path.startswith(str(base) + "/") for path in mountpoints),
        "Unexpected mount inside instance directory.",
    )
    if m["status"] == "ready":
        require(type(req.get("finalBackup")) is bool, "Choose a backup policy.")
        plan = deletion_plan(base, m)
        if req["finalBackup"]:
            backup(base, m)
        site = Path("/etc/nginx/conf.d") / ("studio-" + base.name + ".conf")
        require(
            site.exists() == bool(domain_of(base)) and not site.is_symlink(),
            "Unexpected Nginx route. Check the server.",
        )
        save_schedule(base, None)
        m.update(status="deleting", deletion=plan)
        atomic(base / "manifest.json", m)
    else:
        plan = m["deletion"]
    remove_site(base, m)
    # Resume an interrupted removal by immutable IDs. Never target a newly created namesake.
    present = set(capture("ps", "-aq", "--no-trunc").splitlines())
    for cid in plan["containers"].values():
        if cid in present:
            docker("stop", "--time", "60", cid, timeout=100)
            docker("container", "rm", cid)
    networks = set(capture("network", "ls", "-q", "--no-trunc").splitlines())
    for nid in plan["networks"].values():
        if nid in networks:
            docker("network", "rm", nid)
    volumes = set(capture("volume", "ls", "-q").splitlines())
    for volume, created in plan["volumes"].items():
        if volume in volumes:
            require(
                volume in (prefix(base) + "-data", prefix(base) + "-postgres")
                and created
                and capture("volume", "inspect", "--format", "{{.CreatedAt}}", volume) == created,
                "Volume changed during deletion.",
            )
            docker("volume", "rm", volume)
    shutil.rmtree(base)


def dispatch(req):
    os.umask(0o077)
    os.environ["PATH"] = "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
    for key in ("DOCKER_HOST", "DOCKER_CONTEXT", "DOCKER_TLS", "DOCKER_TLS_VERIFY", "DOCKER_CERT_PATH"):
        os.environ.pop(key, None)
    require(os.geteuid() == 0, "Odoo management requires a root SSH account on Linux.")
    op = req["op"]
    if op == "list":
        return inventory()
    if op == "download":
        return metadata(req["id"])
    signal.signal(signal.SIGHUP, signal.SIG_IGN)
    STORE.mkdir(parents=True, exist_ok=True, mode=0o700)
    private(STORE).chmod(0o700)
    if op == "deleteBackup":
        confirm_delete(req)
        remove_archive(req["id"])
        return {"id": req["id"]}
    if op == "prepare":
        space(STORE, req["size"])
        return {"ready": True}
    if op == "upload":
        return publish(identifier(req["id"]), "Uploaded backup", req["sha256"])
    if op in ("create", "restore"):
        STUDIO.mkdir(parents=True, exist_ok=True, mode=0o700)
        private(STUDIO)
        with lock("orbit-create-instance"), tempfile.TemporaryDirectory(dir=STUDIO) as temp:
            stage = Path(temp)
            if op == "restore":
                meta = metadata(req["id"])
                archive = STORE / (req["id"] + ".zip")
                require(digest(archive) == meta["sha256"], "Backup integrity check failed.")
                v = extract(archive, stage)
            else:
                v = req["version"]
            return provision(req, stage, v)
    key = identifier(req["id"])
    base = STUDIO / key if (STUDIO / key).exists() else ORBIT / key
    with lock(prefix(base) + "-control"):
        m = instance(base)
        if op == "deleteInstance":
            with lock("orbit-create-instance"), lock("studio-nginx"):
                delete_instance(base, m, req)
            return {"id": key}
        require(m["status"] == "ready", "Instance is not ready.")
        if op == "schedule":
            save_schedule(base, req["settings"], req.get("source"))
            return {"id": key}
        if op == "scheduled":
            policy = read(SCHEDULES / key / "settings.json")
            calendar(policy)
            result = backup(base, m, scheduled=True)
            rotate(key, policy["keep"], result["id"])
            return result
        if op == "backup":
            return backup(base, m)
        require(
            capture("inspect", "--format", "{{.State.Running}}", m["applicationContainer"]) == "true",
            "Start Odoo before changing its settings.",
        )
        if op == "repair":
            repair_assets(base, m, req["backupId"])
        elif op == "configure":
            s = req["settings"]
            require(s["workers"] or not domain_of(base), "Public domains require at least one worker.")
            configure(
                base,
                m,
                {
                    "workers": s["workers"],
                    "max_cron_threads": s["cron"],
                    "limit_time_real": s["timeout"],
                    "log_level": s["log"],
                },
            )
        elif op == "domain":
            with lock("studio-nginx"):
                publish_domain(base, m, req)
        else:
            raise Failure("Unsupported Odoo operation.")
        return {"id": key}


def main(encoded):
    try:
        result = dispatch(json.loads(base64.b64decode(encoded)))
    except Failure as error:
        result = {"error": str(error)}
    except subprocess.TimeoutExpired:
        result = {"error": "Odoo operation timed out. Check server state before retrying."}
    except (zipfile.BadZipFile, ValueError, KeyError, TypeError):
        result = {"error": "Invalid archive or instance metadata."}
    except Exception:  # noqa: BLE001 - never return subprocess details or secrets over IPC
        result = {
            "error": "Odoo operation failed. Check server prerequisites, disk space and container logs."
        }
    print(json.dumps(result))
