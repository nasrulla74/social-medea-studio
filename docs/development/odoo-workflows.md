# Odoo accounting workflows

The managed API migration adds `odoo_connections`, `accounting_workflows` and `workflow_runs`. Apply it with the managed deployment updater before opening the new desktop build. Preserve the existing `AI_CREDENTIAL_KEY` when moving the API. Connection secrets use authenticated encryption bound to the workspace and connection. Workspace owners and administrators can use every saved Odoo login in that workspace.

## First setup

1. Use a sandbox Odoo database first. Create a dedicated Odoo login with only the needed company and accounting permissions. The Studio API needs access to Odoo JSON-RPC at a public HTTPS domain on port 443 with IPv4 DNS. The database name is the Odoo database, not the Studio PostgreSQL database.
2. Open **Settings → Odoo connections → Add connection**. Enter the address, database, login and API key. Test and save. Use the pencil to edit or rotate the key. Changing login or destination requires entering a new key. Once mappings or workflows exist, use a separate connection to change the database or domain.
3. Select **Accounts**, choose a company, and map the invoice income and vendor expense accounts. Repeat for each company. Defaults are copied into new workflow configurations. Existing workflows retain their explicit accounts.
4. Under **AI Agents → Connections** set up an active vision-capable model if you want extraction. Manual entry works without AI.
5. Open **Workflows → New workflow**. Choose a category, document type, company, journal and account. Optionally choose an existing partner, bank or cash journal, payment method, AI connection and instructions. The journal and payment choices follow the document direction. Duplicate a workflow to create variations.

## Run and review

Choose the bill or invoice slot and paste a screenshot with Ctrl+V. Switch to Payment slip and paste the second image. You can also drop a file, choose a PNG or JPEG up to 5 MiB per slot, or paste text. **Extract details** sends both images and text to the selected provider. Use it only with authorized documents. AI output replaces the review fields. Confirm the Odoo partner, dates, reference, description, amount and currency against the original. Use a unique reference even for receipts. Uncheck any attachment you want to exclude from Odoo. The original images stay out of Studio’s database. Leaving the run panel discards unsaved input.

**Post with payment** creates and verifies the draft, attaches selected files to the move, posts it and registers payment through Odoo. An empty payment amount means the full document total. Uncheck payment to post only the document. This workflow uses one gross accounting line in company currency with no separate taxes. Use Odoo directly for itemized, foreign currency or tax-split entries. Verify Odoo’s actual payment status and balance. Bank reconciliation may still be needed.

## Errors and recovery

Check **History** and Odoo before retrying. Odoo commits each remote write independently. A failure at attachment, posting or payment can leave a draft or posted move. Complete any outstanding steps on the existing move in Odoo. Studio blocks a repeat submission using the same database, company, document type, partner and reference. A definite Odoo rejection before draft creation allows retry. Ambiguous failures stay blocked for manual reconciliation. Never change a reference solely to bypass this protection.

## Automated checks

After building shared types and the database client, run the following from the repository root.

```sh
pnpm --dir apps/api build
node --test apps/api/workflows.test.cjs
pnpm --dir apps/desktop exec vitest run --config config/vitest.config.ts tests/features/workflows
```
