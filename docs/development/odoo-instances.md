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
- The remote directory is /var/lib/social-medea/backups. ZIPs contain a PostgreSQL custom dump, filestore, extra addons and a manifest. Studio excludes Git internals and the original credential files. The archives may contain other secrets and customer data. They are private files without application-level encryption. Use encrypted disks and keep independent encrypted off-site copies. Monitor disk use on the host. Manual and uploaded archives remain until you delete them.
- Download uses a private temporary file, byte count and SHA-256 verification before final rename. Upload a trusted Studio ZIP, Orbit download ZIP or standard Odoo ZIP with manifest.json and dump.sql. Limit each ZIP to 20 GiB, 50 GiB expanded and 500,000 entries. Links, traversal, unsupported attachment stores and mismatched checksums fail validation. Plain SQL imports require a patched PostgreSQL client with restricted mode and a maximum line size of 16 MiB.
- Select **Restore as new instance** on a remote backup. Studio keeps the source intact, uses new infrastructure credentials, preserves Odoo user logins and disables scheduled jobs. An uploaded archive stays available for additional restores. Existing configuration and domain settings are not copied. Review email, webhooks, payments, scheduled jobs and external services before using a restored system. Custom Python dependencies and Enterprise modules must be compatible with the official image. Only restore trusted sources. SQL and custom module code can execute during restore and startup.
- Keep the desktop connected until completion. Operations time out after two hours. Lost connections may leave a job running, incomplete uploads or failed resources. Check the inventory, Docker state and logs before retrying. Failed provisioning preserves resources for operator review and attempts to stop its new containers. Failed installations require manual cleanup.

## Scheduled snapshots

Choose **Schedule backups** for a ready instance. Select daily or one weekday, a UTC time and a retention count from 1 to 90. Use **Add time (UTC)** for up to 24 different times or weekdays with one shared retention count. Duplicate or overlapping times are rejected. Leave enough time for each backup and upload to finish. A systemd timer skips a trigger if its service is already running. Use **Schedules** to see active policies, all times and the last result, then **View scheduled ZIPs** to filter the backup directory. Select **Off** to disable the timer. Each run briefly stops a running application and uses the same database, attachment and addon checks as a manual backup. Schedule a maintenance window and stagger large instances. A failed snapshot leaves previous backups in place. Successful snapshots rotate only scheduled ZIPs for the same instance.

The VPS needs systemd and /usr/bin/python3. Studio installs a private worker under /var/lib/social-medea/schedules per instance. Re-save schedules after upgrading Studio to update those workers. Timers run with the desktop closed and skip missed times during downtime. Refresh the directory for the last attempt. Check next runs with `systemctl list-timers 'studio-odoo-*'` and review a failure with `journalctl -u studio-odoo-INSTANCE_UUID.service`. Disable schedules before retiring an Orbit installation.

## Instance management

Click the domain to open a published instance over HTTPS in your browser. Private instances require an SSH tunnel. The **Manage instance** menu (three dots) contains the following controls.

- **Rename instance** updates the display name. Container names, storage paths, prior archives and the instance ID stay unchanged.
- **All options** reads the running image’s configuration registry and the explicit options in odoo.conf. Filter by option name. Edit supported resource, cron, database pool, logging, email and related values. Infrastructure, paths, unsafe startup switches and unrecognized extensions are locked. Credentials are hidden. The SMTP password is write-only. Review changes during a maintenance window. Saving restarts Odoo and runs a login health check.
- **Extra addons** lists module paths discovered from manifests on disk. This includes modules that have not been installed in the database.
- **Instance logs** reads the latest 50 to 1,000 lines with a 96 KB tail limit. Refresh on demand. Common secret patterns are filtered. Treat all log output as sensitive.
- **Reset master password** updates the Odoo database manager password using salted PBKDF2-SHA512 and restarts Odoo. It does not change application user passwords or expose the database manager publicly.

## Cloudflare R2 copies

1. Install a current rclone on the VPS and create a private Cloudflare R2 bucket. Create an object read/write API token limited to that bucket. Use the S3 access key ID and secret key.
2. Select **Manage instance → Cloudflare R2** and enter the account ID, bucket and keys. Saving tests bucket listing and updates the existing timer worker. Only the standard account endpoint is supported. The root-only rclone configuration under /var/lib/social-medea/r2 contains the keys in plaintext. Secure the VPS and disk.
3. Create a manual snapshot to verify write access. The app copies new manual, final and scheduled ZIPs to `studio/<instance UUID>/<backup UUID>.zip` and checks the remote byte count. A verified copy shows the bucket in the local backup directory. Use **Copy to R2** to retry a local backup for that instance.
4. A failed upload keeps the local ZIP and skips that run’s rotation. Use R2 lifecycle policies for separate cloud retention. Disconnecting, deleting an instance, deleting a local ZIP and automatic rotation leave R2 objects intact. The bucket label records the last successful copy, not current object availability.
5. To recover from R2, download the trusted ZIP from the bucket and use **Upload ZIP**. Test a complete restore before relying on these copies.

## Restored stylesheets

Restore discovers nested extra addon repositories by their module manifests. For existing instances, take a backup and use **Repair web assets** with installed files first. Studio refreshes the addon search path, restarts Odoo and clears generated CSS and JavaScript bundles through Odoo. Hard-refresh the browser to regenerate them.

If the installed om_account_asset module or its account_asset.scss file is missing, choose a trusted backup containing that addon from the same Odoo series. Studio checks the ZIP checksum and restores only the missing module or stylesheet. Verify the addon revision and dependencies yourself. A database-only ZIP cannot supply missing code. Check Odoo logs and the browser console if compilation still fails.

## Removal

Type the first eight characters of the selected ID and confirm the server and ID in the native dialog. **Delete backup** permanently removes one Studio archive and its metadata. **Delete instance** targets provisioned Studio instances only. Use Orbit to remove Orbit deployments. The default final backup must succeed before removal proceeds. Keep an independent copy before deleting production data.

Deletion disables the Studio schedule, removes the matching Studio Nginx route, both containers, their private networks and named volumes, and the instance directory. Existing archives, images, DNS and certificates remain. Review DNS and Certbot separately. If interrupted during cleanup, check server state and retry the deleting row. Do not recreate or rename its resources during removal.

## Validation

From apps/desktop run the following checks.

```sh
pnpm run typecheck
pnpm run lint
pnpm exec vitest run --config config/vitest.config.ts tests/features/servers
python3 -B tests/features/servers/test_odoo_worker.py
python3 -B tests/features/servers/test_postgres_worker.py
pnpm exec vite build
```

Before production use, rehearse provisioning and a full backup, download, upload and restore on a separate staging server. Verify administrator access, attachment checksums, custom modules, permissions and HTTPS. Test rollback and renewals before exposing customer data.
