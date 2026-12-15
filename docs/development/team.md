# Batch 10 — Team

Use a disposable database to apply migrations and test before updating production. Build the shared types and regenerated database client before the API. Run the following from the repository root with the development database configured.

```powershell
pnpm install --frozen-lockfile
pnpm --filter @social-medea/shared-types build
pnpm --filter @social-medea/database generate
pnpm --filter @social-medea/database build
pnpm --filter @social-medea/database db:deploy
pnpm --filter @social-medea/api build
node --test apps/api/team.test.cjs
pnpm --dir apps/desktop typecheck
pnpm --dir apps/desktop lint
```

## Acceptance checks

1. Open Team → Access & security as owner. Invite an admin and a manager using the existing private invitation codes. Use separate user profiles. Check password and session management under the same tab.
2. Assign an active client to the manager. Confirm the manager sees the client and unread notification in the correct workspace. Mark it read and verify the bell updates. Assignments do not change the existing workspace-wide read permissions.
3. Submit a post from Content Studio. Assign it under Team → Assignments to an admin. Only the assigned admin or an owner can decide the review. Unassigned reviews are open to admins and owners. Request changes and check the author's inbox. Submit again and approve.
4. Check history for invitations, membership changes, assignments and approval events. Notification fan-out can produce separate rows for each recipient. This is a team activity log, not a system-wide compliance audit. It starts after migration and stores short caption excerpts.
5. Deactivate a test member. Check their assignments are cleared. Verify stale edits are rejected in another session. Confirm viewers cannot manage assignments or read history and that switching workspaces clears the visible inbox.

The bell checks every minute. The inbox shows the latest 50 notifications. No email or external notifications are sent. Existing owners retain override authority. No Meta setup is needed.
