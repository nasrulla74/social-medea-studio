# Managed PostgreSQL

Open **Servers → Managed Database** as a workspace owner or administrator. Use a dedicated Linux VPS with root SSH, SFTP, Python 3.9+ and recent rootful Docker (28 or newer for loopback publishing). Verify the SSH fingerprint before saving. Authorized users sharing server root access can see the same resources.

## Create and connect

- Select **New database**, choose PostgreSQL 16 or 17 and select development or production. Production enables PostgreSQL data checksums at initialization. Use a lowercase identifier starting with a letter. Keep the initial owner password in your password manager.
- Each database has its own official image pinned at creation, private Docker network, persistent volume and fixed loopback port in the 15432–16431 range. Manifests and dumps live under /var/lib/social-medea/postgres on the server. This tab only manages databases created here. If Studio’s API uses a managed database, changing its settings or access can interrupt authentication. Odoo databases are managed separately.
- Click the database name for an SSH port-forward command. Verify the server key independently in the terminal. If 15432 is busy on your workstation, change the first port in the command and the client. Connect to 127.0.0.1 with the forwarded port and the database login. Keep public port 5432 closed.

## Access and maintenance

**Manage access** creates SCRAM logins, changes roles, rotates passwords and suspends or re-enables logins. Readers have database-wide read access. Writers can also change data. Owners inherit the shared database owner role for schema work. Use a separate owner for migrations and the least privilege needed for applications. Do not give untrusted users owner access. Changes disconnect existing sessions. Downgrading an owner transfers owned objects to the shared owner. Audit explicit SQL grants and role memberships made outside Studio separately. The directory reports Studio-managed accounts and settings.

**Database settings** configures maximum connections, shared buffers, statement timeout and slow query logging. Adjust RAM limits for all databases sharing the host. A restart interrupts clients. The worker attempts rollback if a restart fails. Check Docker logs and PostgreSQL configuration if the server cannot start. Slow queries can contain sensitive data.

## Backup and recovery

Open **Backups** on the database row. Create a dump and download it before making production changes. Studio runs pg_dump in custom format, checks the archive listing and verifies SHA-256 on download and restore.

**Schedule** uses systemd on the VPS and runs with the desktop closed. Add up to 24 daily or weekday times in UTC. Check the last result in the panel after refreshing. Missed runs during downtime are skipped. Keep 1–90 scheduled dumps locally. Rotation follows a successful scheduled run. Manual dumps stay until removed separately. To inspect the timer use `systemctl list-timers 'studio-postgres-*'`. Save the schedule again after worker upgrades.

**Cloudflare R2** requires rclone on the VPS, a private bucket and a bucket-scoped object read/write token. Enter the account ID, bucket and S3 credentials. The root-only configuration stays on this VPS. Test by creating a dump and checking the R2 badge. Use **Copy to R2** to retry a failed upload. Studio checks object size and keeps local data if upload fails. Objects at `studio/postgres/<database-id>/<backup-id>.dump` contain sensitive data without client-side encryption. Configure R2 lifecycle rules and access controls independently. Keep separate offline copies of the dumps, manifests, checksums and deployment secrets.

**Restore copy** verifies a trusted dump and creates a private development database on the same host and PostgreSQL major version. It creates a new login without copying roles or grants. Verify application data before any manual cutover. For an R2-only entry reconnect the original bucket first. This feature needs the original local backup metadata. If the entire host is lost, retrieve the object independently, verify its checksum and restore into an isolated empty database with a compatible pg_restore client. Recreate roles, permissions and deployment secrets separately. Treat copies with the same security controls as production. Failed provisioning leaves resources for inspection.

This is a single-node deployment. Plan recovery drills, disk monitoring, security updates and any required WAL archiving, replication or failover.
