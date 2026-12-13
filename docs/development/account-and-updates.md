# Desktop 0.2 and managed API rollout

Back up the API database before deploying. On the workstation with the pinned SSH key, pull the feature branch and run the following from the repository root using Node 24 and pnpm 10.34.9.

```sh
pnpm install --frozen-lockfile
node infrastructure/managed/deploy.mjs --update
pnpm --dir apps/desktop dev
```

The additive migration creates workspace invitations and adds a nullable recovery hash. The updater grants the runtime role access to the new table. Keep the existing production credentials. Confirm the production API URL in Server settings before signing in.

## Account security

- In Settings generate a recovery code with the current password and store it offline. Each new code invalidates the previous one. Forgot password consumes the code once and revokes every existing session. Password changes revoke other sessions and invalidate the code. Generate another after either change.
- Active sessions show each login and its last use. Sign out one session or all others. Signing out cannot erase downloaded files or a device’s encrypted local storage.
- Owners can create and edit workspaces, invite by email address, change roles and suspend membership. Admins can view membership. Send the invitation code privately. It expires in 48 hours. Use Accept invitation at login with the matching address and the existing account password or a new password for a first account. Sign in again to refresh workspace choices.

## Server transfer

Use the desktop signed into the production account. Keep an encrypted file export and a separate long vault passphrase. Select **Enable automatic sync** on each device after signing in. Studio checks every minute while unlocked. Switching workspace or signing out stops sync. Vaults are isolated per API, user and workspace. Server details include SSH credentials and pinned fingerprints. Verify incoming host fingerprints independently. Only server connections sync. Odoo and PostgreSQL inventories still load from their hosts.

A removal during sync, a conflicting change or a failed check pauses it. Review both lists, export a safety copy, turn off sync, and use Save to account on the intended source device. Restore skips existing entries. Reconcile conflicting local entries before unlocking again. A fresh sync merges both lists and can reintroduce entries present on just one device. Account recovery cannot recover a vault passphrase.

## Desktop releases

Build from the same reviewed commit on each target OS. Increase apps/desktop/package.json version for each release. Use a trusted Windows signing certificate via electron-builder signing configuration and keep credentials outside the repository.

```sh
pnpm --dir apps/desktop build:win
pnpm --dir apps/desktop build:linux
```

Builds stay under apps/desktop/release/<version>. Test the NSIS installer and Linux AppImage on clean devices. Verify the Windows signature and the SHA-512 digests in latest.yml and latest-linux.yml. Attach the installer, blockmap, AppImage and both YAML files to the same GitHub release tagged v<version>. Preserve filenames. Publish a stable release only after testing. Restrict release write access, especially for Linux where the updater relies on HTTPS and checksums from the release feed.

Installed Windows and AppImage versions check GitHub at startup and every six hours. After download choose immediate restart or installation on exit. Development and portable Windows builds skip updates. Earlier builds without this updater need one manual installation.
