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


def run(args, message, timeout=60, stdin=NULL, stdout=NULL, data=None, check=True, importing=None):
    listing = args[: len(DOCKER) + 1] == [*DOCKER, "ps"]
    with tempfile.TemporaryFile() as output, tempfile.TemporaryFile() as errors:
        result = subprocess.run(
            args,
            check=False,
            stdin=None if data is not None else stdin,
            input=data,
            stdout=output if stdout is None else stdout,
            umask=0o022 if args[0] == "certbot" else -1,
            stderr=errors if listing or importing else NULL,
            timeout=timeout,
        )
        if result.returncode:
            if check and importing:
                errors.seek(max(0, errors.tell() - 65536))
                raise Failure(import_failure(*importing, result.returncode, errors.read(65536)))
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
                        "r2": destination(base.name),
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


def dump_major(stage):
    """Choose only supported official images. Never use raw archive text as a tag."""
    custom = stage / "database.dump"
    sql = stage / "dump.sql"
    if custom.is_file():
        with custom.open("rb") as src:
            header = src.read(4096)
        require(header.startswith(b"PGDMP") and len(header) >= 8, "Invalid PostgreSQL custom dump.")
        # Archive 1.16 starts with PostgreSQL 17. Prefer the embedded pg_dump version.
        if header[5:7] >= b"\x01\x10":
            require(header[5:7] == b"\x01\x10", "Dump archive is newer than supported PostgreSQL.")
            versions = re.findall(rb"(?:^|\x00)(1[7-9])\.[0-9]+", header[:512])
            require(b"19" not in versions, "PostgreSQL 19 dumps are not supported.")
            return 17 if b"17" in versions and b"18" not in versions else 18
        return 16
    if not sql.is_file():
        return 16
    with sql.open("rb") as src:
        header = src.read(65536)
    versions = re.findall(rb"(?m)^-- Dumped (?:from database|by pg_dump) version ([0-9]{1,3})\b", header)
    major = max([16] + [int(v) for v in versions])
    if re.search(rb"(?m)^SET transaction_timeout = 0;\r?$", header):
        major = max(17, major)
    require(major <= 18, "SQL dump requires a newer PostgreSQL version than this worker supports.")
    return major


def pg_mount(major):
    return "/var/lib/postgresql" if major == 18 else "/var/lib/postgresql/data"


def import_failure(phase, major, code, detail):
    # Only fixed messages, a numeric line number and SQLSTATE may cross SSH.
    lower = detail.lower()
    line = re.search(rb"psql:(?:<stdin>|-):([0-9]{1,10}):", lower)
    state = re.search(rb"(?:ERROR|FATAL):\s+([0-9A-Z]{5}):", detail)
    prefix = f"{phase} import failed (PG {major}, exit {code}"
    if line:
        prefix += ", line " + line[1].decode()
    if state:
        prefix += ", SQLSTATE " + state[1].decode()
    reasons = (
        (b"transaction_timeout", "Dump needs PostgreSQL 17 or later."),
        (b"unsupported version", "Unsupported pg_dump archive version."),
        (b"no space left", "Server storage is full. Check Docker disk space."),
        (b"out of memory", "PostgreSQL ran out of memory."),
        (b"invalid command \\restrict", "Update the PostgreSQL client to a patched release."),
        (b"not allowed in restricted mode", "Dump contains a blocked psql command."),
        (b"password authentication failed", "Database authentication failed."),
        (b"could not connect", "Temporary database connection failed."),
        (b"extension", "Check required extensions and their ownership on the source."),
        (b"must be owner", "Re-export without object ownership or access grants."),
        (b"permission denied", "Insufficient import privileges. Check dump ownership and grants."),
        (b"must be superuser", "Dump requires privileged operations. Use a standard Odoo export."),
        (b"role ", "Source role unavailable. Re-export without owners or access grants."),
        (b"collation", "Source collation unavailable in the PostgreSQL image."),
        (b"invalid byte sequence", "Check source encoding and archive integrity."),
        (b"already exists", "Duplicate database objects. Check the source dump."),
        (b"duplicate key", "Duplicate rows violate a database constraint."),
        (b"syntax error", "SQL syntax not supported by this PostgreSQL version."),
        (b"unexpected end", "Incomplete dump. Export a fresh backup."),
    )
    reason = next((msg for token, msg in reasons if token in lower),
                  "Check dump integrity, PostgreSQL compatibility and server resources.")
    return prefix + "). " + reason


def restore_database(stage, db, v, phase="Restore", major=16):
    dump = stage / "database.dump"
    # Both formats run as the restricted db owner, never as postgres.
    if dump.exists():
        args = ["pg_restore", "--no-owner", "--no-acl", "--exit-on-error"]
    else:
        dump = stage / "dump.sql"
        restrict_sql(dump)
        args = ["psql", "-X", "-v", "VERBOSITY=verbose", "-v", "ON_ERROR_STOP=1", "-f", "-"]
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
            importing=(phase, major),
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



# Migration runs only on an isolated copy. No downloaded code runs on the SSH host.
UPGRADE_TARGETS = {"18.0": "19.0", "19.0": "20.0"}
OPENUPGRADE = {
    "19.0": "f23311d26bc02fa3a339878dbaade81710a7b7eb",
    "20.0": "49d1749bdcc777f04601ef2dd3727ee788c41d24",
}
UPGRADELIB = "3d0e6e0435ba1cca74a4003b15c3f16c382c122b"


def upgrade_archive(key, expected, destination):
    meta = metadata(identifier(key))
    archive = STORE / (key + ".zip")
    require(meta["version"] == expected, "Backup version changed. Refresh Backups.")
    require(digest(archive) == meta["sha256"], "Backup integrity check failed.")
    v, total, addons, _ = inspect_zip(archive)
    require(v == expected and not addons, "Choose a standard Odoo ZIP without extra addons.")
    space(destination, 9 * GIB + total * 3)
    require(extract(archive, destination) == expected, "Unexpected archive version.")


def migration_code(root, repo, commit, folders):
    require(repo in ("OpenUpgrade", "openupgradelib") and re.fullmatch("[0-9a-f]{40}", commit),
            "Invalid migration engine revision.")
    conn = http.client.HTTPSConnection("codeload.github.com", timeout=45)
    try:
        with tempfile.TemporaryFile() as tmp:
            conn.request("GET", "/OCA/" + repo + "/zip/" + commit)
            response = conn.getresponse()
            require(response.status == 200, "Cannot fetch the pinned OCA migration engine.")
            until = time.monotonic() + 240
            while chunk := response.read(1024**2):
                tmp.write(chunk)
                require(tmp.tell() <= 256 * 1024**2 and time.monotonic() < until,
                        "Migration engine download exceeded limits.")
            with zipfile.ZipFile(tmp) as z:
                size = 0
                for item in z.infolist():
                    if item.is_dir():
                        continue
                    parts = item.filename.split("/")[1:]
                    if not parts or parts[0] not in folders:
                        continue
                    size += item.file_size
                    require(size < GIB and not {"", ".", ".."}.intersection(parts)
                            and not stat.S_ISLNK(item.external_attr >> 16), "Invalid engine archive.")
                    dest = root.joinpath(*parts)
                    require(root in dest.resolve().parents, "Invalid migration script path.")
                    dest.parent.mkdir(exist_ok=True, parents=True)
                    with z.open(item) as source, dest.open("xb") as output:
                        shutil.copyfileobj(source, output, 1024**2)
    except (OSError, http.client.HTTPException, zipfile.BadZipFile):
        raise Failure("Unable to download migration engine. Check HTTPS access to codeload.github.com.")
    finally:
        conn.close()


def coverage(text):
    done = set()
    for line in text.splitlines():
        match = re.match(r"^\|\s*(?:\|del\|\s*)?([a-zA-Z0-9_]+)\s*\|\s*(Done|Nothing to do)\s*\|", line)
        if match:
            done.add(match[1])
    return done


def engine(stage, target):
    root = stage / "migration"
    root.mkdir()
    revision = OPENUPGRADE[target]
    # Administrators can opt into a reviewed newer OCA revision once coverage is available.
    pin = Path("/etc/social-medea/openupgrade-" + target + ".commit")
    if pin.exists():
        require(private(pin).stat().st_size <= 64, "Invalid OpenUpgrade revision file.")
        revision = pin.read_text().strip()
    migration_code(root, "OpenUpgrade", revision, {"openupgrade_framework", "openupgrade_scripts", "docsource"})
    filename = "modules180-190.rst" if target == "19.0" else "modules190-200.rst"
    path = root / "docsource" / filename
    require(path.is_file(), "Missing target migration coverage.")
    done = coverage(path.read_text())
    scripts = root / "openupgrade_scripts" / "scripts" / "base"
    require("base" in done and any(scripts.glob(target + ".*/pre*.py")),
            "OCA base migration is not ready for " + target + ". Import a fully upgraded ZIP instead.")
    # Refuse a plain "-u all" that skipped the framework or upgrade path.
    for folder in {p.parent for p in scripts.glob(target + ".*/pre*.py")}:
        (folder / "pre-00-studio-check.py").write_text(
            "import sys\nfrom pathlib import Path\n\n"
            "def migrate(cr, version):\n"
            "    if 'odoo.addons.openupgrade_framework' not in sys.modules:\n"
            "        raise RuntimeError('Missing OpenUpgrade framework')\n"
            "    Path('/var/lib/odoo/.studio-upgrade').write_text(str(version))\n"
        )
    migration_code(root, "openupgradelib", UPGRADELIB, {"openupgradelib"})
    for path in [root, *root.rglob("*")]:
        path.chmod(0o755 if path.is_dir() else 0o644)
    return root, done


def core_modules(image):
    code = ("from pathlib import Path; "
            "print('\\n'.join(p.parent.name for p in "
            "Path('/usr/lib/python3/dist-packages/odoo/addons').glob('*/__manifest__.py')))")
    modules = set(capture("run", "--rm", "--network", "none", "--entrypoint", "python3",
                          image, "-c", code).splitlines())
    require({"base", "web"} <= modules, "Cannot identify standard modules in official Odoo image.")
    return modules


# Odoo ships these separately maintained design-themes in its official images.
# Their 18/19 models only extend abstract theme.utils. They still run through
# Odoo's module update and must pass the installed-version check after migration.
DESIGN_THEMES_18_19 = frozenset({"theme_common", "theme_anelusia", "theme_odoo_experts"})


def missing_coverage(source, target, installed, covered, old_modules, new_modules):
    missing = installed - covered
    if (source, target) == ("18.0", "19.0") and "website" in installed and "website" in covered:
        eligible = DESIGN_THEMES_18_19.intersection(old_modules, new_modules)
        if "theme_common" in installed and "theme_common" in eligible:
            missing = missing - eligible
    return sorted(missing)


def upgrade_query(db, sql):
    return capture("exec", db, "psql", "-X", "-U", "odoo", "-d", "odoo", "-Atc", sql)


def validate_modules(db, allowed, expected):
    query = ("SELECT name, state, coalesce(latest_version,'') FROM ir_module_module "
             "WHERE state IN ('installed','to install','to remove','to upgrade')")
    modules = set()
    for line in upgrade_query(db, query).splitlines():
        name, state, release = line.split("|")
        require(re.fullmatch("[A-Za-z0-9_]+", name) and state == "installed",
                "Pending module operations. Complete them before taking the backup.")
        require(release.startswith(expected + "."), "Incomplete module migration: " + name[:64])
        modules.add(name)
    require("base" in modules, "Missing installed base module.")
    extra = sorted(modules - allowed)
    require(not extra, "Unsupported or extra modules: " + ", ".join(extra)[:155])
    return modules


@contextlib.contextmanager
def migration_db(pg, network, password, stage, directory=None):
    # Anonymous PostgreSQL volume belongs only to this --rm container.
    env = stage / "temporary-postgres.env"
    atomic(env, "POSTGRES_PASSWORD=" + secrets.token_hex(32) + "\n")
    cid = capture("run", "-d", "--rm", "--network", network, "--network-alias", "migration-db",
                  "--env-file", str(env), "--log-opt", "max-size=5m",
                  *(["-v", str(directory) + ":/returned:ro"] if directory else []), pg)
    require(re.fullmatch("[0-9a-f]{64}", cid), "Invalid temporary PostgreSQL identity.")
    try:
        for _ in range(90):
            if docker("exec", cid, "pg_isready", "-h", "127.0.0.1", "-U", "postgres", check=False):
                break
            time.sleep(1)
        else:
            raise Failure("Temporary PostgreSQL startup timed out.")
        sql = ("CREATE ROLE odoo LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD '"
               + password + "';\nCREATE DATABASE odoo OWNER odoo;\n")
        docker("exec", "-i", cid, "psql", "-X", "-U", "postgres", "-v", "ON_ERROR_STOP=1",
               data=sql.encode())
        yield cid
    finally:
        docker("stop", "--time", "30", cid, timeout=45, check=False)


def identity_check(db):
    return upgrade_query(
        db, "SELECT md5(string_agg(id::text || ':' || name || ':' || coalesce(create_date::text,''), "
            "',' ORDER BY id)) FROM res_company"
    )


def migrate_copy(stage, db, network, image, password, root, target):
    uid, gid = [int(capture("run", "--rm", "--network", "none", "--entrypoint", "id", image, f, "odoo"))
                for f in ("-u", "-g")]
    require(uid > 0 and gid > 0, "Invalid Odoo migration user.")
    data = stage / "migration-data"
    files = data / "filestore" / "odoo"
    files.parent.mkdir(parents=True)
    if (stage / "filestore").exists():
        (stage / "filestore").rename(files)
    else:
        files.mkdir()
    own_tree(data, uid, gid)
    conf = stage / "migration.conf"
    atomic(conf, "[options]\ndb_host = migration-db\ndb_user = odoo\ndb_password = " + password
           + "\ndb_name = odoo\ndata_dir = /var/lib/odoo\nmax_cron_threads = 0\nworkers = 0\n",
           0o640, gid)
    name = "studio-migrate-" + uuid.uuid4().hex
    try:
        docker("run", "--rm", "--name", name, "--network", network,
               "--security-opt", "no-new-privileges", "--cap-drop", "ALL",
               "--log-opt", "max-size=10m", "--log-opt", "max-file=2",
               "-v", str(data) + ":/var/lib/odoo", "-v", str(root) + ":/migration:ro",
               "-v", str(conf) + ":/etc/odoo/odoo.conf:ro", "-e", "PYTHONPATH=/migration",
               "--entrypoint", "odoo", image, "-c", "/etc/odoo/odoo.conf", "-d", "odoo",
               "--addons-path=/usr/lib/python3/dist-packages/odoo/addons,/migration",
               "--upgrade-path=/migration/openupgrade_scripts/scripts", "--load=base,web,openupgrade_framework",
               "--no-http", "--stop-after-init", "--update=all", "--limit-time-real=3600",
               timeout=3700, message="OpenUpgrade failed for " + target + ". Check module coverage and disk space.")
    except subprocess.TimeoutExpired:
        docker("stop", name, timeout=45, check=False)
        raise
    require(not any(p.is_symlink() or not (p.is_file() or p.is_dir()) for p in data.rglob("*")),
            "Unexpected migration output.")
    marker = data / ".studio-upgrade"
    require(marker.is_file() and marker.stat().st_size < 100
            and UPGRADE_TARGETS.get(".".join(marker.read_text().split(".")[:2])) == target,
            "OpenUpgrade did not execute the expected base migration. No instance was created.")
    verify_files(db, files)
    files.rename(stage / "filestore")
    with (stage / "database.dump").open("wb") as out:
        docker("exec", db, "pg_dump", "-U", "odoo", "-Fc", "--no-owner", "--no-acl", "odoo",
               stdout=out, timeout=1800, message="Cannot save the migrated database.")
    (stage / "dump.sql").unlink(missing_ok=True)


CLIENT_SHA = "55f2e07f2697aa84399d97b556961f33f72c25127731e08632e4f52f1a204bef"
CLIENT_ENTRY = """
import json, sys
code, mode, contract = json.load(sys.stdin)
sys.argv = ['upgrade', mode, '--dump', '/exchange/source.dump', '--target', '20.0',
            '--contract', contract, '--no-restore']
exec(compile(code, 'upgrade', 'exec'), {'__name__': '__main__', '__file__': 'upgrade'})
"""


def official_result(exchange, files):
    for path in exchange.rglob("*"):
        info = path.lstat()
        require(stat.S_ISDIR(info.st_mode) or (stat.S_ISREG(info.st_mode) and info.st_nlink == 1),
                "Unsafe Odoo upgrade result.")
    dumps = [p for p in exchange.iterdir() if p.name != "filestore" and (p / "toc.dat").is_file()]
    require(len(dumps) == 1, "No complete result from Odoo. Check contract eligibility and request status before retrying.")
    with (dumps[0] / "toc.dat").open("rb") as toc:
        require(toc.read(5) == b"PGDMP", "Invalid Odoo upgrade dump.")
    delta = exchange / "filestore"
    for path in delta.rglob("*"):
        if path.is_dir():
            continue
        rel = path.relative_to(delta)
        if rel.parts[0] == "checklist":
            continue
        require(re.fullmatch("[0-9a-f]{2}/[0-9a-f]{40}", str(rel)), "Unexpected upgrade attachment.")
        dest = files / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        path.replace(dest)
    return dumps[0]


def official_upgrade(exchange, files, pg, options):
    with contextlib.closing(http.client.HTTPSConnection("upgrade.odoo.com", timeout=30)) as conn:
        conn.request("GET", "/upgrade")
        response = conn.getresponse()
        code = response.read(256 * 1024)
        require(response.status == 200 and hashlib.sha256(code).hexdigest() == CLIENT_SHA,
                "Cannot verify the Odoo upgrade client. Update Studio before submitting.")
    recipe = ("FROM " + pg + "\nRUN apt-get update && apt-get install -y --no-install-recommends "
              "python3 openssh-client rsync ca-certificates && rm -rf /var/lib/apt/lists/*\n")
    helper = docker("build", "--quiet", "-", data=recipe.encode(), stdout=None, timeout=900,
                    message="Cannot build Odoo upgrade client. Check Docker build support and disk space.")
    require(re.fullmatch("sha256:[0-9a-f]{64}", helper), "Cannot verify upgrade client image.")
    own_tree(exchange, 65534, 65534)
    name = "studio-official-" + uuid.uuid4().hex
    try:
        docker("run", "--rm", "-i", "--name", name, "--user", "65534:65534", "--cap-drop", "ALL",
               "--security-opt", "no-new-privileges", "--read-only", "--log-driver", "none",
               "--tmpfs", "/tmp:rw,noexec,nosuid,size=32m", "-e", "HOME=/tmp",
               "-v", str(exchange) + ":/exchange", "-w", "/exchange", "--entrypoint", "python3",
               helper, "-I", "-c", CLIENT_ENTRY, timeout=10800,
               data=json.dumps([code.decode(), options["mode"], options["contract"]]).encode(),
               message="Odoo upgrade failed. Check contract, outbound HTTPS/SSH and request status before retrying.")
    except subprocess.TimeoutExpired:
        docker("stop", name, timeout=45, check=False)
        raise Failure("Upgrade timed out. Check request status with Odoo before retrying.")
    return official_result(exchange, files)


def export_copy(db, path):
    with path.open("xb") as out:
        docker("exec", db, "pg_dump", "-U", "odoo", "-Fc", "--no-owner", "--no-acl", "odoo",
               stdout=out, timeout=1800, message="Cannot export upgrade database.")


def upgrade(req, stage):
    source = req["source"]
    target = UPGRADE_TARGETS.get(source)
    require(target and target == req["target"], "Choose 18 to 19 or 19 to 20.")
    external = req.get("resultId")
    require(not external or external != req["id"], "Select a separate upgraded ZIP.")
    official = req.get("official")
    if "official" in req:
        require(source == "19.0" and external is None and isinstance(official, dict)
                and official.get("consent") is True and official.get("mode") in ("test", "production")
                and isinstance(official.get("contract"), str)
                and re.fullmatch("[A-Za-z0-9][A-Za-z0-9_-]{2,79}", official["contract"]),
                "Official upgrades require consent, an eligible contract and a 19.0 backup.")
    local = not external and not official
    if local and target == "20.0":
        require(Path("/etc/social-medea/openupgrade-20.0.commit").exists(),
                "OCA 20.0 base migration is not ready. Upload and select a completed 20.0 ZIP.")
    upgrade_archive(req["id"], source, stage)
    if local:
        root, done = engine(stage, target)
    major = dump_major(stage)
    pg = pull("postgres:" + str(major))
    old_modules = core_modules(pull("odoo:" + source))
    image = pull("odoo:" + target)
    new_modules = core_modules(image)
    network = "studio-upgrade-" + uuid.uuid4().hex
    password = secrets.token_hex(32)
    docker("network", "create", "--internal", network)
    try:
        with migration_db(pg, network, password, stage) as db:
            restore_database(stage, db, source, "Source Odoo " + source, major)
            verify_files(db, stage / "filestore")
            before = validate_modules(db, old_modules, source)
            companies = identity_check(db)
            require(companies, "Missing source company records.")
            if official:
                exchange = stage / "exchange"
                exchange.mkdir()
                export_copy(db, exchange / "source.dump")
            if local:
                missing = missing_coverage(source, target, before, done, old_modules, new_modules)
                require(not missing, "OpenUpgrade coverage missing for: " + ", ".join(missing)[:150])
                migrate_copy(stage, db, network, image, password, root, target)
                after = validate_modules(db, new_modules, target)
                require(identity_check(db) == companies, "Company records changed during migration.")
        if official:
            major = 18
            pg = pull("postgres:18")
            result = stage / "result"
            result.mkdir()
            files = result / "filestore"
            if (stage / "filestore").exists():
                (stage / "filestore").rename(files)
            directory = official_upgrade(exchange, files, pg, official)
            with migration_db(pg, network, password, stage, directory) as db:
                docker("exec", "--user", "65534:65534", db, "pg_restore", "--no-owner", "--no-acl",
                       "--exit-on-error", "-U", "odoo", "-d", "odoo", "-Fd", "/returned",
                       timeout=3600, importing=("Official Odoo 20", major))
                after = validate_modules(db, new_modules, target)
                require(identity_check(db) == companies, "Odoo result company records do not match.")
                verify_files(db, files)
                export_copy(db, result / "database.dump")
            stage = result
        elif external:
            result = stage / "result"
            result.mkdir()
            upgrade_archive(external, target, result)
            if dump_major(result) > major:
                major = dump_major(result)
                pg = pull("postgres:" + str(major))
            with migration_db(pg, network, password, stage) as db:
                restore_database(result, db, target, "External Odoo " + target, major)
                verify_files(db, result / "filestore")
                after = validate_modules(db, new_modules, target)
                require(identity_check(db) == companies, "Upgraded ZIP company records do not match.")
            stage = result
        require(not ((before & new_modules) - after), "Expected standard modules missing after upgrade.")
    finally:
        docker("network", "rm", network, check=False)
    restore = dict(req, op="restore")
    restore.pop("official", None)
    return provision(restore, stage, target, images=(image, pg, major))


def provision(req, stage, v, images=None):
    space(STUDIO, 9 * GIB)
    if images:
        image, pg, major = images
    else:
        major = dump_major(stage) if req["op"] == "restore" else 16
        image, pg = pull("odoo:" + version(v)), pull("postgres:" + str(major))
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
        "postgresMajor": major,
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
            pgdata + ":" + pg_mount(major),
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
            restore_database(stage, db, v, "New Odoo " + v, major)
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


def save_schedule(base, settings, source=None, kind="odoo"):
    key = identifier(base.name)
    folder = SCHEDULES / key
    name = "studio-" + kind + "-" + key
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
        when = times(settings)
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
Description={kind} backup {key}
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
Description={kind} backup timer {key}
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
        (m["databaseContainer"], p + "-postgres", pg_mount(m.get("postgresMajor", 16))),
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
            snapshot(base, m)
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
    if (R2 / base.name).exists():
        store_destination(base, None)
    shutil.rmtree(base)


R2 = Path("/var/lib/social-medea/r2")


def destination(key):
    folder = R2 / identifier(key)
    if (folder / "destination.json").exists():
        return read(folder / "destination.json")["bucket"]
    return None


def store_destination(base, settings):
    folder = R2 / identifier(base.name)
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    private(folder)
    conf = folder / "rclone.conf"
    record = folder / "destination.json"
    if not settings:
        record.unlink(missing_ok=True)
        conf.unlink(missing_ok=True)
        return
    require(shutil.which("rclone"), "Install rclone on the server before configuring Cloudflare R2.")
    bucket = settings["bucket"]
    require(
        re.fullmatch("[a-z0-9][a-z0-9-]{1,61}[a-z0-9]", bucket)
        and re.fullmatch("[a-f0-9]{32}", settings["account"])
        and re.fullmatch("[a-zA-Z0-9]{16,64}", settings["access"])
        and re.fullmatch("[a-zA-Z0-9+/=_-]{32,128}", settings["secret"]),
        "Invalid R2 credentials or bucket.",
    )
    value = f"""[studio]
type = s3
provider = Cloudflare
access_key_id = {settings["access"]}
secret_access_key = {settings["secret"]}
endpoint = https://{settings["account"]}.r2.cloudflarestorage.com
region = auto
no_check_bucket = true
"""
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        temp = Path(tmp) / "credentials"
        atomic(temp, value)
        run(
            [
                "rclone",
                "--config",
                str(temp),
                "lsf",
                "studio:" + bucket,
                "--dirs-only",
                "--max-depth",
                "1",
                "--retries",
                "1",
            ],
            "R2 connection failed. Check the account, bucket and object read/write token.",
            timeout=90,
        )
        os.replace(temp, conf)
    atomic(record, {"bucket": bucket})


def mirror(key, backup_id):
    bucket = destination(key)
    if not bucket:
        return
    conf = private(R2 / key / "rclone.conf")
    with lock("studio-archive-" + identifier(backup_id)):
        meta = metadata(backup_id)
        require(meta.get("instanceId") == key, "Backup belongs to another instance.")
        src = STORE / (backup_id + ".zip")
        target = "studio:" + bucket + "/studio/" + key + "/" + src.name
        cmd = ["rclone", "--config", str(conf), "--retries", "2"]
        error = "Local ZIP saved. R2 upload or verification failed. Check rclone, quota and token permissions."
        run(
            [*cmd, "copyto", str(src), target, "--immutable", "--s3-chunk-size", "16M"],
            error,
            timeout=5400,
        )
        info = json.loads(run([*cmd, "lsjson", "--stat", target], error, stdout=None, timeout=90))
        require(info["Size"] == meta["size"], error)
        atomic(STORE / (backup_id + ".json"), dict(meta, r2=bucket))


def snapshot(base, m, scheduled=False):
    result = backup(base, m, scheduled=scheduled)
    mirror(base.name, result["id"])
    return result


def times(policy):
    slots = [policy, *policy.get("additional", [])]
    require(len(slots) <= 24, "At most 24 backup times are supported.")
    result = []
    for i, slot in enumerate(slots):
        value = calendar(dict(slot, keep=policy["keep"]))
        require(
            not any(
                slot["time"] == other["time"]
                and (slot["day"] == other["day"] or "daily" in (slot["day"], other["day"]))
                for other in slots[:i]
            ),
            "Overlapping backup times.",
        )
        result.append(value)
    return "\nOnCalendar=".join(result)


def instance_logs(app, lines):
    require(type(lines) is int and 1 <= lines <= 1000, "Invalid log line limit.")
    with tempfile.TemporaryFile() as output:
        result = subprocess.run(
            [*DOCKER, "logs", "--timestamps", "--tail", str(lines), app],
            stdout=output,
            stderr=subprocess.STDOUT,
            timeout=30,
            check=False,
        )
        require(result.returncode == 0, "Cannot read Odoo logs.")
        output.seek(max(0, output.tell() - 96000))
        text = output.read().decode(errors="replace")
    return "\n".join(
        "[sensitive line omitted]"
        if re.search(
            r"(?i)passw|passwd|authorization|cookie|token|api.?key|secret|://[^/ ]+@|session_id|private key",
            line,
        )
        else line
        for line in text.splitlines()
    )


# Read the image's own option registry. Never echo credentials or unknown extension values.
OPTIONS_SCRIPT = """from odoo.tools import config
import json
config.parse_config(['-c','/etc/odoo/odoo.conf'])
print(json.dumps({k:str(v) if not any(s in k for s in ('passw','passwd','token','secret','private_key')) else '[protected]' for k,v in config.options.items() if isinstance(k,str)}))
"""
LIMITS = {
    "import_file_maxbytes": (1, 2**32),
    "import_file_timeout": (1, 3600),
    "websocket_rate_limit_delay": (0, 60000),
    "limit_memory_hard_cron": (0, 2**40),
    "limit_memory_soft_cron": (0, 2**40),
    "workers": (0, 32),
    "max_cron_threads": (0, 8),
    "limit_time_real": (30, 3600),
    "limit_time_cpu": (1, 3600),
    "limit_time_real_cron": (-1, 86400),
    "limit_time_worker_cron": (0, 86400),
    "limit_memory_hard": (0, 2**40),
    "limit_memory_soft": (0, 2**40),
    "limit_memory_hard_gevent": (0, 2**40),
    "limit_memory_soft_gevent": (0, 2**40),
    "limit_request": (1, 10000000),
    "db_maxconn": (1, 500),
    "db_maxconn_gevent": (0, 500),
    "smtp_port": (1, 65535),
    "websocket_keep_alive_timeout": (1, 3600),
    "websocket_rate_limit_burst": (1, 10000),
    "transient_age_limit": (0, 8760),
    "osv_memory_count_limit": (0, 10000000),
}
CHOICES = {
    "log_db_level": ("info", "warning", "error", "critical", "debug"),
    "log_level": (
        "info",
        "warn",
        "debug",
        "error",
        "critical",
        "debug_sql",
        "debug_rpc",
        "debug_rpc_answer",
        "test",
        "notset",
    ),
    **{
        k: ("True", "False")
        for k in (
            "smtp_ssl",
            "reportgz",
            "skip_auto_install",
            "default_productivity_apps",
            "unaccent",
            "translate_modules_enabled",
            "without_demo",
            "geoip_enabled",
            "log_db_enabled",
            "proxy_mode",
            "list_db",
            "syslog",
            "logrotate",
            "show_sql",
            "disable_monthly_report",
            "enable_route_analytics",
            "load_language_enabled",
        )
    },
}
TEXT = {
    "db_app_name",
    "load_language",
    "smtp_password",
    "email_from",
    "from_filter",
    "smtp_server",
    "smtp_user",
    "log_handler",
    "language",
    "csv_internal_sep",
    "timezone",
    "db_template",
    "server_wide_modules",
}
VISIBLE = {
    "import_url_regex",
    "publisher_warranty_url",
    "reinit",
    "with_demo",
    "pre_upgrade_scripts",
    "x_sendfile",
    "log_config",
    "smtp_ssl_certificate_filename",
    "pg_path",
    "db_replica_host",
    "db_replica_port",
    "overwrite_existing_translations",
    "db_host",
    "db_port",
    "db_name",
    "db_user",
    "dbfilter",
    "addons_path",
    "data_dir",
    "http_interface",
    "http_port",
    "gevent_port",
    "longpolling_port",
    "http_enable",
    "db_sslmode",
    "logfile",
    "pidfile",
    "geoip_city_db",
    "geoip_country_db",
    "screenshots",
    "screencasts",
    "bin_path",
    "upgrade_path",
    "reportgz",
    "dev_mode",
    "demo",
    "test_enable",
    "test_tags",
    "test_file",
    "import_partial",
    "init",
    "update",
    "stop_after_init",
    "save",
    "config",
}
PROTECTED = {
    "list_db",
    "server_wide_modules",
    "syslog",
    "logrotate",
    "db_template",
    "proxy_mode",
    "without_demo",
}


def options(base, m):
    raw = capture("exec", "--user", "odoo", m["applicationContainer"], "python3", "-c", OPTIONS_SCRIPT)
    available = json.loads(raw.splitlines()[-1])
    explicit = config(base)["options"]
    rows = []
    for name in sorted(set(available) | set(explicit)):
        if not re.fullmatch("[a-z][a-z0-9_]{0,79}", name):
            continue
        editable = name in (LIMITS.keys() | CHOICES.keys() | TEXT) - PROTECTED
        value = explicit.get(name, available.get(name, ""))
        if name == "smtp_password":
            value = ""
        if not editable and name not in VISIBLE | PROTECTED:
            value = "[protected]"
        if re.search(r"://[^/ ]+@|(?i:password|passwd|token|secret)=", value):
            value = "[protected]"
        rows.append(
            {
                "name": name,
                "value": value[:2048],
                "editable": editable,
                "explicit": name in explicit,
                "choices": list(CHOICES.get(name, ())),
            }
        )
    return rows


def apply_options(base, m, changes):
    allowed = {row["name"] for row in options(base, m) if row["editable"]}
    for name, value in changes.items():
        require(
            name in allowed
            and isinstance(value, str)
            and re.fullmatch(r"[^\x00-\x1f\x7f]{0,512}", value),
            "Invalid or managed configuration option.",
        )
        if name in LIMITS:
            lo, hi = LIMITS[name]
            require(
                re.fullmatch("-?[0-9]{1,13}", value) and lo <= int(value) <= hi,
                f"{name} must be between {lo} and {hi}.",
            )
        elif name in CHOICES:
            require(value in CHOICES[name], "Invalid value for " + name)
        else:
            require(name in TEXT and (name == "smtp_password" or "://" not in value), "Invalid option.")
    require(int(changes.get("workers", 1)) or not domain_of(base), "Public domains require workers.")
    configure(base, m, changes)
    if "smtp_password" in changes:
        (base / "odoo.conf.previous").unlink(missing_ok=True)


def master_hash(password):
    require(
        isinstance(password, str)
        and 14 <= len(password) <= 256
        and not re.search(r"[\r\n\0]", password),
        "Invalid master password.",
    )
    # Odoo uses passlib's adapted base64 PBKDF2-SHA512 format.
    salt = secrets.token_bytes(16)

    def encode(value):
        return base64.b64encode(value).decode().rstrip("=").replace("+", ".")

    hashed = hashlib.pbkdf2_hmac("sha512", password.encode(), salt, 600000)
    return "$pbkdf2-sha512$600000$" + encode(salt) + "$" + encode(hashed)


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
    if op in ("create", "restore", "upgrade"):
        STUDIO.mkdir(parents=True, exist_ok=True, mode=0o700)
        private(STUDIO)
        with lock("orbit-create-instance"), tempfile.TemporaryDirectory(dir=STUDIO) as temp:
            stage = Path(temp)
            if op == "upgrade":
                return upgrade(req, stage)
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
        if op == "open":
            return {"domain": domain_of(base)}
        if op == "rename":
            require(re.fullmatch("[A-Za-z0-9][A-Za-z0-9 ._-]{1,59}", req["name"]), "Invalid name.")
            atomic(base / "manifest.json", dict(m, name=req["name"]))
            return {"id": key}
        if op == "addons":
            root = base / "extra-addons"
            return {"addons": [str(path.relative_to(root)) for path in addon_index(root).values()]}
        if op == "logs":
            return {"logs": instance_logs(m["applicationContainer"], req["lines"])}
        if op == "options":
            return {"options": options(base, m)}
        if op == "storage":
            policy = schedule_info(key)
            if policy:
                policy.pop("last", None)
                save_schedule(base, policy, req.get("source"))
            store_destination(base, req["settings"])
            return {"id": key}
        if op == "mirror":
            require(destination(key), "Configure Cloudflare R2 first.")
            mirror(key, req["backupId"])
            return {"id": key}
        if op == "schedule":
            save_schedule(base, req["settings"], req.get("source"))
            return {"id": key}
        if op == "scheduled":
            policy = read(SCHEDULES / key / "settings.json")
            times(policy)
            result = snapshot(base, m, True)
            rotate(key, policy["keep"], result["id"])
            return result
        if op == "backup":
            return snapshot(base, m)
        require(
            capture("inspect", "--format", "{{.State.Running}}", m["applicationContainer"]) == "true",
            "Start Odoo before changing its settings.",
        )
        if op == "master":
            configure(base, m, {"admin_passwd": master_hash(req["password"])})
            (base / "odoo.conf.previous").unlink(missing_ok=True)
        elif op == "applyOptions":
            apply_options(base, m, req["changes"])
        elif op == "repair":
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
