# Odoo Community database upgrades

This desktop feature uses the existing trusted SSH worker. No Studio API deployment or Studio database migration is needed. Use a disposable test server first. Keep independent copies of both the database and filestore.

## Supported paths

- **18.0 → 19.0** uses the pinned [OCA OpenUpgrade revision](https://github.com/OCA/OpenUpgrade/tree/f23311d26bc02fa3a339878dbaade81710a7b7eb) and [openupgradelib](https://github.com/OCA/openupgradelib/tree/3d0e6e0435ba1cca74a4003b15c3f16c382c122b). Standard modules require Done or Nothing to do in the target coverage table, with one narrow 18 → 19 exception. The official theme_common, theme_anelusia and theme_odoo_experts modules from odoo/design-themes can update when present in both official images with the website migration covered. Check website menus, templates, custom snippets and styling on the new instance before cutover. This check cannot guarantee correctness.
- **19.0 → 20.0** accepts a complete, externally migrated ZIP or a request to Odoo’s official service with an eligible contract. Community alone does not guarantee eligibility. The [reviewed OCA coverage](https://github.com/OCA/OpenUpgrade/blob/49d1749bdcc777f04601ef2dd3727ee788c41d24/docsource/modules190-200.rst) does not mark base ready. The worker blocks that local engine. An administrator may opt into a future independently tested OCA commit by putting its exact 40-character lowercase Git SHA in /etc/social-medea/openupgrade-20.0.commit, owned by root without group or other write permission. The same module and migration checks apply. Never bypass coverage or edit version fields.
- No Enterprise or custom modules, extra addon trees, pending module operations, external filestores, direct 18 → 20 jumps or in-place upgrades.

## Procedure

1. Upload a trusted standard Odoo ZIP with manifest, database and complete filestore under Servers → Odoo Instances → Backups. A Studio archive with no addon files is also accepted. Excluding files does not uninstall custom modules.
2. For an external migration, use a trusted migration provider separately. Upload the complete target-version Odoo ZIP for the same database as a second backup. Standalone SQL dumps and partial filestores are unsupported. Importing a ZIP keeps processing on your host.
3. On the original backup choose Upgrade database, name the new instance, select local migration, the official service or the target ZIP, and confirm the server and backup IDs. Imported results are checked against company IDs, names and creation dates. This is a consistency check, not proof of provenance.
4. Keep the desktop open. The worker uses official Docker images, PostgreSQL 16–18 selected from the dump header, temporary isolated storage and an internal network. Local migration downloads code from codeload.github.com. Allow ample free space for both images, restored PostgreSQL data, extracted files and the final instance. Temporary resources normally stop on completion. Check disk and Docker after host interruptions.
5. The new instance uses a private loopback port, retained database logins and disabled cron. Review outgoing integrations before logging in. Verify company and user data, account balances, taxes, stock, attachments, access rules and representative business flows. Keep the original instance unchanged until acceptance. There is no automatic cutover.

## Development checks

Run from the repository root on a test machine.

```powershell
python apps/desktop/tests/odoo_upgrade_test.py
pnpm --dir apps/desktop typecheck
pnpm --dir apps/desktop lint
pnpm --dir apps/desktop exec vitest run --config config/vitest.config.ts tests/features/servers
```

Test a disposable standard 18.0 fixture, an unsupported module, a mismatched result and a complete externally upgraded pair. Check source ZIP hashes and instance counts before and after each attempt.

## Import diagnostics

The worker chooses a PostgreSQL image for the new copy using the SQL dump and pg_dump versions or custom archive header. Existing databases are not upgraded in place. A newer dump can require another image download. On failure, check whether the source, external result or final instance failed. The app reports a sanitized error category and, when available, SQLSTATE and SQL line number. Never share a raw dump, SQL statement or credential in an error report.

## Official service for 19 → 20

Start with Test (neutralized data). Production submits a real upgrade request and may affect your subscription. Only proceed after testing and freezing writes for cutover. Both modes require explicit authorization to send the full database dump (including secrets, personal data and database-backed attachments) and contract code to Odoo. Review Odoo’s retention terms. No source filestore is uploaded. The VPS needs outbound HTTPS and SSH to Odoo’s transfer server and Docker build support.

Studio checks the source first, runs a checksum-pinned client in a disposable container, then combines returned attachments with the local files. A changed client, missing result, unsupported modules or failed consistency check blocks creation. Allow up to three hours for transfer and processing. Requests cannot be resumed in Studio. Check request status with Odoo before resubmitting after interruptions. Removing temporary local files does not delete provider copies.
