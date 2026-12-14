# Odoo accounting workflows

The managed API migration adds `odoo_connections`, `accounting_workflows` and `workflow_runs`. Apply it with the managed deployment updater before opening the new desktop build. Preserve the existing `AI_CREDENTIAL_KEY` when moving the API. Connection secrets use authenticated encryption bound to the workspace and connection. Workspace owners and administrators can use every saved Odoo login in that workspace.

## First setup

1. Use a sandbox Odoo database first. Create a dedicated Odoo login with only the needed company and accounting permissions. The Studio API needs access to Odoo JSON-RPC at a public HTTPS domain on port 443 with IPv4 DNS. The database name is the Odoo database, not the Studio PostgreSQL database.
2. Open **Settings → Odoo connections → Add connection**. Enter the address, database, login and API key. Test and save. Use the pencil to edit or rotate the key. Changing login or destination requires entering a new key. Once mappings or workflows exist, use a separate connection to change the database or domain.
3. Select **Accounts**, choose a company, and map the invoice income and vendor expense accounts. Repeat for each company. Defaults are copied into new workflow configurations. Existing workflows retain their explicit accounts.
4. Under **AI Agents → AI Connections**, configure a vision-capable model. New and previously unassigned workflows automatically use the workspace’s active OpenAI connection named `openai-key` when exactly one matches. Existing selections stay pinned. Check the connection shown in **Run** before pasting. To keep documents local during entry, select **Configuration → AI extraction → Manual entry** and save before adding images.
5. Open **Workflows → New workflow**. Choose a category, document type, company, journal and account. Optionally choose an existing partner, bank or cash journal, payment method, AI connection and instructions. The journal and payment choices follow the document direction. Duplicate a workflow to create variations.

## Run and review

In **AI Agents → AI Connections**, edit a connection to load the provider’s model list. For a new or replacement key, enter the key and click **Load models**. Filter the list and choose the model, or enter its exact ID if the provider omits an alias. Save, then click the plug icon. Confirm to send a synthetic image for a small, potentially billable test. A listed model may lack image support or require additional permissions. The test checks image input and text output with the saved model and key. It never sends a receipt.

In **Configuration**, choose the tested connection. Edit **Extraction prompt** and **Output format** separately. Keep the field labels and use one repeatable Product block. Enter fixed values after the labels. Choose **Use mapped defaults** to rebuild the format from the selected company, account, journal and payment settings.

For the H. Buchaa example, select **Customer invoice**, then **Use H. Buchaa preset**. Check that the selected company has the named sales journal, income account, Bank journal and inbound Manual Payment method. Check the product spelling before posting. The preset fills configuration choices only where a unique match exists. Save the workflow after checking the selections.

Choose the bill or invoice slot and paste a screenshot with Ctrl+V. Switch to Payment slip and paste the second image. You can also drop a file, choose a PNG or JPEG up to 5 MiB per slot, or paste text. **Adding an image immediately sends both current images and source text to the selected AI provider** and replaces the review. Wait for extraction to finish before adding another image. Use only authorized documents. For text alone click **Extract details**. Choose **Extract again** to rerun.

Review and edit the labeled text before posting. The provided prompt copies the invoice date to the due and payment dates, requests the payment amount from Amount, and uses Total as the single-line unit price. For multiple lines, check each quantity and unit price against the total. Leave an unavailable payment amount blank until you verify it. Edit Customer or Vendor directly in the review. A matching configured partner keeps its saved ID. Verify the account, journal, dates and currency. Choose which originals to attach to the Odoo move. The attachment checkboxes have no effect on extraction. Original images stay out of Studio’s database. Leaving the run panel discards unsaved input.

Posting looks up names in the selected company and shared records. It reuses unique case-insensitive matches and stops for ambiguous or archived matches. Missing customers, vendors and named service products are created in the selected company. The Odoo login needs permission to create those records. Review spelling carefully because a typo can create a new record. These records can remain if a later step fails.

Pasted receipt text appears as one Note line below the items by default. It preserves line breaks and may appear on customer-facing invoices. Clear **Add receipt text as a Note line** to use the text for extraction only. Image attachments remain independent.

**Post + payment** creates and verifies the draft, attaches selected files to the move, posts it and registers payment. Uncheck payment to post only the document. Up to 50 tax-free product lines in company currency can use the same mapped account and journal. Use exact, unique Odoo product names, or leave Product blank and enter a description. Use Odoo directly for foreign currency or tax-split entries. Check the resulting payment status and balance. Bank reconciliation may still be needed.

## Errors and recovery

Check **History** and Odoo before retrying. Odoo commits each remote write independently. A failure at attachment, posting or payment can leave a draft or posted move. Complete any outstanding steps on the existing move in Odoo. Studio blocks a repeat submission using the same database, company, document type, partner and reference. A definite Odoo rejection before draft creation allows retry. Ambiguous failures stay blocked for manual reconciliation. Never change a reference solely to bypass this protection.

## Automated checks

After building shared types and the database client, run the following from the repository root.

```sh
pnpm --dir apps/api build
node --test apps/api/workflows.test.cjs
pnpm --dir apps/desktop exec vitest run --config config/vitest.config.ts tests/features/workflows
```
