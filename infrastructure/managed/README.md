# Studio production API on the managed OVH host

The desktop talks to `https://api.appeul.com/api/v1`. Only the API needs a database login. PostgreSQL stays on the managed Docker network with its existing loopback binding. This installation targets an empty Studio production database on 192.99.245.110. It never starts another database or moves an Odoo database.

## Before switching accounts

1. On the Windows PC that has the saved servers, run the updated desktop with the original local API and sign into the original workspace. Use the same OS account and desktop profile. Keep this installation available until you have tested the transfer.
2. In **Servers → Server transfer**, select **Export encrypted file**. Use a unique vault passphrase of at least 16 characters. Choose a new file name outside your repository. Store the passphrase separately. This file includes SSH keys, passwords, passphrases and pinned fingerprints.
3. Verify the VPS key with your provider. The deployer uses Windows OpenSSH with strict host key checking. Connect once using the same PC and verify the fingerprint if this host is new. The default key is `$HOME\.ssh\postgresql_192`. You can set `$env:STUDIO_SSH_KEY` to a different file path.
4. Verify that DNS points directly to the VPS. Remove any incorrect AAAA record. Permit inbound TCP 80 and 443 at OVH and on the VPS for Caddy. Keep SSH allowed. Leave 3001, 5432 and the managed database port closed externally. If UFW is active, use `ufw allow 80/tcp` and `ufw allow 443/tcp`. The installer needs both web ports free.
5. The host needs Ubuntu 24.04, root SSH, curl, Docker with BuildKit, and Docker Compose v2. Check disk headroom and have a backup before deployment.

## Install from Windows PowerShell

From the repository root with Node 24, Git and OpenSSH, run

```powershell
node infrastructure/managed/deploy.mjs
```

The command uses a Git archive of the current commit for the API build. Local environment files, SSH keys and unrelated desktop code are excluded. It may prompt for your SSH key passphrase several times. Enter the production database name shown in the list. The installer checks the database container, volume and deployment identity. It refuses an existing application schema on first installation.

Choose a new production workspace name, owner name, email and password. This is an independent login. Defaults are MVR, Indian/Maldives and English. Type DEPLOY after checking the target. The installer backs up the database, creates separate migration and runtime logins, applies committed Prisma migrations, initializes the owner and starts the API and Caddy. It checks the health endpoint locally on the server and again from the Windows PC. A successful response includes a connected database.

## Transfer and sign in

Sign out of the local workspace. Use **Server settings** at login to test and save `https://api.appeul.com/api/v1`. Sign in with the new production account. In **Servers → Server transfer**, choose **Import encrypted file** and verify the fingerprints. Then choose **Save to account** to store an encrypted snapshot in the production database.

On another supported desktop, use the same account and workspace, choose **Restore from account** and enter the vault passphrase. Fresh packaged builds default to this endpoint. Development builds retain localhost until configured. Run `pnpm --dir apps/desktop dev` for desktop-only development or `pnpm --dir apps/desktop build:win` on Windows for a new Windows installer.

- API business records are shared directly. Existing local business tables are not copied by this installer. Odoo and Docker inventories refresh from the selected host over SSH.
- Server backup is manual. Save again after changes. Restores add missing host, port and username combinations without overwriting local entries. Cloud saves replace the previous encrypted snapshot after confirmation. The vault is limited to 90,000 encoded characters per account and workspace. Preserve your passphrase and a separate encrypted export. The server cannot recover a lost passphrase.
- Device settings, remembered login tokens and OS encryption keys remain local. Do not copy Electron user data folders between computers.

## Operations

After pulling reviewed code, use `node infrastructure/managed/deploy.mjs --update` with the same database and domain. Inspect errors before retrying. If initial setup was interrupted before owner creation, run the original install command again. The deployment files and pre-deployment dumps are in /etc/social-medea-api, accessible to root. Protect deployment.json, migration.env, runtime.env and independent encrypted off-site database backups. Configure ongoing database backups separately. Test recovery and monitor available disk space.

Check the server with

```sh
cd /etc/social-medea-api
docker compose ps
docker compose logs --tail 80 api https
curl --fail https://api.appeul.com/api/v1/health
```

Do not share the contents of environment files, connection strings, private keys or unredacted logs.
