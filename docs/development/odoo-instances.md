# Odoo Instances

Open **Servers**, select a saved server using Monitor or Docker, then choose **Odoo Instances**. A workspace owner or administrator needs a verified SSH connection. The Electron main process checks permissions and the pinned server key for each operation.

## Server requirements

- Use a dedicated Linux server with root SSH, Python 3.9+, SFTP and rootful Docker on the default Unix socket. The worker expects local Docker volumes and standard UID mapping. Rootless Docker and remote volume drivers are unsupported.
- Reserve at least 10 GiB free before installation, plus space for database growth, Docker layers, backups, and temporary files. Leave extra space for the expanded ZIP and database during restore.
- Public domains need Nginx with the standard conf.d include, systemd, Certbot with webroot support and automatic renewal, and public access to ports 80 and 443. Point the hostname to the server first. Check all A and AAAA records. The worker creates an IPv4 listener. Use an IPv4 DNS record on a dedicated host.
- Studio discovers instances under /opt/social-medea/instances and compatible Orbit manifests under /opt/orbit/instances. These host resources are visible to authorized administrators with access to the same root account. They are not separated by workspace on disk.

## Deployment

1. Choose **New instance**. Select an official Odoo 16.0 through 20.0 image, a name, administrator email and a unique password of at least 14 characters. Save the login in a password manager.
2. The worker pulls the selected tag and PostgreSQL 16, records digests and creates a restricted database role, internal database network, two volumes and loopback-only HTTP and websocket ports. Initial provisioning creates a database without demo data. Each installation uses the current image for that tag. Restore requires a compatible database and custom modules for the same Odoo major version.
3. Check the login page using an SSH tunnel before publishing. The table shows the HTTP port. Configuration changes restart Odoo. Studio attempts to restore the previous file and restart if the health check fails.
4. Set at least one HTTP worker before using **Set domain**. The first assignment provisions a Let's Encrypt certificate and HTTPS route. Studio does not replace existing domains or DNS records. Verify certificate renewal, login, live updates, proxy headers and the Odoo system parameter `web.base.url` after publishing.

## Backup and recovery

- Choose **Back up with addons** during a maintenance window. The application stops during the database snapshot and ZIP creation. Studio attempts to resume it in a finally block. Check the container state after interruptions. Never run parallel changes through Docker, Orbit or another tool during this window.
- The remote directory is /var/lib/social-medea/backups. ZIPs contain a PostgreSQL custom dump, filestore, extra addons and a manifest. Studio excludes Git internals and the original credential files. The archives may contain other secrets and customer data. They are private files without application-level encryption. Use encrypted disks and keep independent encrypted off-site copies. Manage retention and disk use on the host.
- Download uses a private temporary file, byte count and SHA-256 verification before final rename. Upload a trusted Studio ZIP, Orbit download ZIP or standard Odoo ZIP with manifest.json and dump.sql. Limit each ZIP to 20 GiB, 50 GiB expanded and 500,000 entries. Links, traversal, unsupported attachment stores and mismatched checksums fail validation. Plain SQL imports require a patched PostgreSQL client with restricted mode and a maximum line size of 16 MiB.
- Select **Restore as new instance** on a remote backup. Studio keeps the source intact, uses new infrastructure credentials, preserves Odoo user logins and disables scheduled jobs. An uploaded archive stays available for additional restores. Existing configuration and domain settings are not copied. Review email, webhooks, payments, scheduled jobs and external services before using a restored system. Custom Python dependencies and Enterprise modules must be compatible with the official image. Only restore trusted sources. SQL and custom module code can execute during restore and startup.
- Keep the desktop connected until completion. Operations time out after two hours. Lost connections may leave a job running, incomplete uploads or failed resources. Check the inventory, Docker state and logs before retrying. Failed provisioning preserves resources for operator review and attempts to stop its new containers. There is no automatic deletion.

## Validation

From apps/desktop run the following checks.

```sh
pnpm run typecheck
pnpm run lint
pnpm exec vitest run --config config/vitest.config.ts tests/features/servers
python3 -B tests/features/servers/test_odoo_worker.py
pnpm exec vite build
```

Before production use, rehearse provisioning and a full backup, download, upload and restore on a separate staging server. Verify administrator access, attachment checksums, custom modules, permissions and HTTPS. Test rollback and renewals before exposing customer data.
