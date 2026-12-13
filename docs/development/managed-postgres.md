# Managed PostgreSQL

Open **Servers → Managed Database** as a workspace owner or administrator. Use a dedicated Linux VPS with root SSH, SFTP, Python 3.9+ and recent rootful Docker (28 or newer for loopback publishing). Verify the SSH fingerprint before saving. Authorized users sharing server root access can see the same resources.

## Create and connect

- Select **New database**, choose PostgreSQL 16 or 17 and select development or production. Production enables PostgreSQL data checksums at initialization. Use a lowercase identifier starting with a letter. Keep the initial owner password in your password manager.
- Each database has its own official image pinned at creation, private Docker network, persistent volume and fixed loopback port in the 15432–16431 range. Manifests and dumps live under /var/lib/social-medea/postgres on the server. This tab only manages databases created here. It leaves Studio’s own API database and Odoo databases alone.
- Click the database name for an SSH port-forward command. Verify the server key independently in the terminal. If 15432 is busy on your workstation, change the first port in the command and the client. Connect to 127.0.0.1 with the forwarded port and the database login. Keep public port 5432 closed.

## Access and maintenance

**Manage access** creates SCRAM logins, changes roles, rotates passwords and suspends or re-enables logins. Readers have database-wide read access. Writers can also change data. Owners inherit the shared database owner role for schema work. Use a separate owner for migrations and the least privilege needed for applications. Do not give untrusted users owner access. Changes disconnect existing sessions. Downgrading an owner transfers owned objects to the shared owner. Audit explicit SQL grants and role memberships made outside Studio separately. The directory reports Studio-managed accounts and settings.

**Database settings** configures maximum connections, shared buffers, statement timeout and slow query logging. Adjust RAM limits for all databases sharing the host. A restart interrupts clients. The worker attempts rollback if a restart fails. Check Docker logs and PostgreSQL configuration if the server cannot start. Slow queries can contain sensitive data.

**Backups** creates a private custom-format pg_dump, checks the archive listing and verifies SHA-256 on download. Use pg_restore with a compatible client on a separate test database. Recreate roles separately or restore with appropriate ownership mapping. Keep encrypted off-site copies and monitor server space. Manage dump retention on the server.

This is a single-node deployment. Odoo scheduling and R2 copies apply only to Odoo ZIPs. Before production use, arrange independent automated PostgreSQL backups, recovery drills, monitoring, security updates and any required WAL archiving, replication or failover. Failed provisioning leaves resources for inspection. Review the manifest and logs before retrying.
