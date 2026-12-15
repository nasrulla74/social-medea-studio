"""One-host production installation for an existing Studio-managed PostgreSQL instance."""

import fcntl
import getpass
import hashlib
import json
import os
import re
import secrets
import socket
import subprocess
import sys
import tempfile
import time
import uuid
from pathlib import Path

HOME = Path("/etc/social-medea-api")
DATABASES = Path("/var/lib/social-medea/postgres")
TABLES = [
    "workspaces",
    "users",
    "workspace_memberships",
    "workspace_counters",
    "clients",
    "client_contacts",
    "brands",
    "social_accounts",
    "services",
    "service_packages",
    "service_package_items",
    "client_subscriptions",
    "client_services",
    "ai_connections",
    "ai_agents",
    "server_vaults",
    "workspace_invites",
    "odoo_connections",
    "accounting_workflows",
    "workflow_runs",
    "media_storage",
    "media_assets",
    "media_events",
    "content_posts",
    "publication_slots",
    "meta_flows",
    "meta_accounts",
    "meta_deliveries",
    "campaigns",
    "campaign_expenses",
    "daily_metrics",
    "billing_invoices",
    "billing_payments",
    "ai_generations",
    "team_events",
]


def check(condition, message):
    if not condition:
        raise SystemExit(message)


def command(*args, capture=False, **opts):
    if capture:
        if "stdout" in opts:
            raise ValueError("Choose either captured output or a destination stream.")
        opts["stdout"] = subprocess.PIPE
    result = subprocess.run(args, check=True, **opts)
    if capture:
        return result.stdout.decode().strip()


def backup_database(container, name):
    backups = HOME / "backups"
    backups.mkdir(mode=0o700, exist_ok=True)
    snapshot = backups / (str(uuid.uuid4()) + ".dump")
    with tempfile.NamedTemporaryFile(dir=backups, suffix=".part") as output:
        command("docker", "exec", container, "pg_dump", "-U", "postgres", "-Fc", name, stdout=output)
        output.seek(0)
        command(
            "docker",
            "exec",
            "-i",
            container,
            "pg_restore",
            "--list",
            stdin=output,
            stdout=subprocess.DEVNULL,
        )
        os.link(output.name, snapshot)
    return snapshot


def write(path, value):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False, mode="w") as temp:
        temp.write(value)
    os.replace(temp.name, path)


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def select_db():
    choices = []
    for path in DATABASES.glob("*/manifest.json"):
        data = json.loads(path.read_text())
        if data["environment"] != "production" or data["state"] != "ready":
            continue
        check(
            str(uuid.UUID(data["id"])) == path.parent.name == data["id"]
            and re.fullmatch("[a-z][a-z0-9_]{1,30}", data["name"]),
            "Invalid production manifest.",
        )
        choices.append(data)
        print(data["name"], "· PostgreSQL", data["version"], "· port", data["port"], "·", data["id"])
    check(choices, "No ready production database found in Managed Database.")
    selected = input("Type the exact production database name > ").strip()
    matches = [item for item in choices if item["name"] == selected]
    check(len(matches) == 1, "Select exactly one production database.")
    return matches[0]


def install(domain, mode):
    check(
        mode in ("install", "update")
        and len(domain) <= 253
        and re.fullmatch(r"(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}", domain),
        "Invalid hostname or mode.",
    )
    check(
        "192.99.245.110" in socket.gethostbyname_ex(domain)[2],
        "Point the DNS A record directly at 192.99.245.110 before installation.",
    )
    command("docker", "compose", "version")
    db = select_db()
    key, name = db["id"], db["name"]
    container = "studio-pg-" + key
    network = container + "-net"
    label = command(
        "docker",
        "inspect",
        "--format",
        '{{index .Config.Labels "studio.postgres"}} {{.State.Status}} {{range .Mounts}}{{if eq .Destination "/var/lib/postgresql/data"}}{{.Name}}{{end}}{{end}}',
        container,
        capture=True,
    )
    check(label == key + " running " + container + "-data", "PostgreSQL identity or state mismatch.")
    command("docker", "network", "inspect", network, capture=True)
    record = HOME / "deployment.json"
    previous = json.loads(record.read_text()) if record.exists() else {}
    check(
        not previous or (previous["id"], previous["domain"]) == (key, domain),
        "Refusing to switch an existing deployment to another database or hostname.",
    )

    def sql(stmt):
        return command(
            "docker",
            "exec",
            "-i",
            container,
            "psql",
            "-XqAt",
            "-v",
            "ON_ERROR_STOP=1",
            "-U",
            "postgres",
            "-d",
            name,
            input=stmt.encode(),
            capture=True,
        )

    if not previous:
        check(mode == "install", "No API installation found.")
        check(
            sql("SELECT count(*) FROM pg_class WHERE relnamespace='public'::regnamespace") == "0",
            "Target must be empty. No existing data will be merged or overwritten.",
        )
        check(
            sql("SELECT count(*) FROM pg_roles WHERE rolname IN ('studio_api','studio_migrate')")
            == "0",
            "Reserved role already exists.",
        )
        for port in (80, 443):
            with socket.socket() as test:
                test.bind(("0.0.0.0", port))
    else:
        check(
            mode == "update" or previous["phase"] != "ready",
            "This deployment is initialized. Use --update.",
        )
    bootstrap = {}
    if previous.get("phase") != "ready":
        bootstrap["BOOTSTRAP_WORKSPACE_NAME"] = input("Workspace name > ").strip()
        bootstrap["BOOTSTRAP_WORKSPACE_SLUG"] = "studio"
        bootstrap["BOOTSTRAP_ADMIN_NAME"] = input("Owner name > ").strip()
        bootstrap["BOOTSTRAP_ADMIN_EMAIL"] = input("Owner email > ").strip()
        password = getpass.getpass("New production login password (16+ characters) > ")
        check(
            16 <= len(password) <= 256 and password == getpass.getpass("Repeat password > "),
            "Password mismatch or invalid length.",
        )
        bootstrap["BOOTSTRAP_ADMIN_PASSWORD"] = password
    print("Target", name, domain, "· HTTPS on ports 80 and 443")
    check(input("Type DEPLOY to continue > ") == "DEPLOY", "Canceled.")
    image = "social-medea-api:" + digest(Path("source.tar"))[:16]
    with Path("source.tar").open("rb") as stream:
        command(
            "docker", "build", "-t", image, "-f", "infrastructure/managed/Dockerfile", "-", stdin=stream
        )
    command("docker", "pull", "caddy:2-alpine")
    snapshot = backup_database(container, name)
    print("Pre-deployment database backup", snapshot)
    if not previous:
        previous = {
            "id": key,
            "domain": domain,
            "phase": "empty",
            "jwt": secrets.token_hex(48),
            "ai": secrets.token_hex(32),
            "api": secrets.token_hex(32),
            "migrate": secrets.token_hex(32),
        }
        write(record, json.dumps(previous))
    if previous["phase"] == "empty":
        sql(f"""BEGIN;
SET LOCAL password_encryption='scram-sha-256';
CREATE ROLE studio_migrate LOGIN PASSWORD '{previous["migrate"]}';
CREATE ROLE studio_api LOGIN PASSWORD '{previous["api"]}';
GRANT CONNECT ON DATABASE "{name}" TO studio_migrate, studio_api;
GRANT USAGE, CREATE ON SCHEMA public TO studio_migrate;
GRANT USAGE ON SCHEMA public TO studio_api;
COMMIT;""")
        previous["phase"] = "schema"
        write(record, json.dumps(previous))

    def url(role):
        return (
            "postgresql://studio_"
            + role
            + ":"
            + previous[role]
            + "@"
            + container
            + ":5432/"
            + name
            + "?schema=public&connection_limit=6"
        )

    write(HOME / "migration.env", "DATABASE_URL=" + url("migrate") + "\n")
    write(
        HOME / "runtime.env",
        f"DATABASE_URL={url('api')}\nAUTH_JWT_SECRET={previous['jwt']}\nAI_CREDENTIAL_KEY={previous['ai']}\n",
    )
    command(
        "docker",
        "run",
        "--rm",
        "--network",
        network,
        "--env-file",
        HOME / "migration.env",
        "-w",
        "/app/packages/database",
        image,
        "pnpm",
        "exec",
        "prisma",
        "migrate",
        "deploy",
    )
    grants = ",".join("public." + t for t in TABLES + ["auth_sessions", "auth_login_attempts"])
    sql(f"GRANT SELECT,INSERT,UPDATE,DELETE ON {grants} TO studio_api;")
    if previous["phase"] != "ready":
        if sql("SELECT count(*) FROM users") == "0":
            code = """const fs=require('node:fs');Object.assign(process.env,JSON.parse(fs.readFileSync(0,'utf8')));require('./dist/scripts/bootstrap-production.js')"""
            command(
                "docker",
                "run",
                "--rm",
                "-i",
                "--network",
                network,
                "--env-file",
                HOME / "runtime.env",
                image,
                "node",
                "-e",
                code,
                input=json.dumps(bootstrap).encode(),
            )
        check(
            int(
                sql(
                    """SELECT count(*) FROM users u JOIN workspace_memberships m ON m."userId"=u.id WHERE m.role='owner' AND u."isActive" AND m."isActive" AND u."passwordHash" IS NOT NULL"""
                )
            )
            > 0,
            "Missing active workspace owner.",
        )
        previous["phase"] = "ready"
        write(record, json.dumps(previous))
    if not (HOME / "meta.env").exists():
        write(HOME / "meta.env", "# Optional Meta publishing configuration\n")
    write(HOME / "compose.yaml", Path("compose.yaml").read_text())
    write(HOME / ".env", f"API_IMAGE={image}\nDB_NETWORK={network}\nAPI_DOMAIN={domain}\n")
    command("docker", "compose", "up", "-d", "--wait", "--wait-timeout", "150", cwd=HOME)
    for _ in range(45):
        try:
            result = command(
                "curl",
                "--silent",
                "--fail",
                "--max-time",
                "5",
                "--resolve",
                domain + ":443:127.0.0.1",
                "https://" + domain + "/api/v1/health",
                capture=True,
            )
            if json.loads(result).get("database") == "connected":
                print("Verified https://" + domain + "/api/v1")
                return
        except (subprocess.CalledProcessError, ValueError):
            pass
        time.sleep(3)
    raise SystemExit("Check DNS, firewall and Caddy logs. Run --update after resolving HTTPS.")


if __name__ == "__main__":
    check(os.geteuid() == 0, "Run via root SSH.")
    os.umask(0o077)
    HOME.mkdir(mode=0o700, exist_ok=True)
    with (HOME / "deploy.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        install(*sys.argv[1:])
