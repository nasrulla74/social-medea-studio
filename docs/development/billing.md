# Batch 08 — Billing

Back up PostgreSQL, run `node infrastructure/managed/deploy.mjs --update` and restart the updated desktop app. The migration adds invoices, payments and an optional unique billing link on workflow runs. Owners and administrators can open Billing.

## First run

1. Set up a package and an active client subscription in Clients → Services. Check the agreed price, currency, cycle, end date, auto-renew and next billing date. Use an explicit next date for an existing service to avoid invoicing past periods.
2. Open Billing → Subscriptions. Generate confirms a single due period, records an invoice and advances the schedule in one transaction. Repeat for missed periods. Without a next date, a new subscription starts on its start date if it has no current period. Future dates are disabled. Dates use the workspace time zone.
3. The first billed day anchors subsequent monthly, quarterly, half-yearly and yearly dates. A January 31 monthly renewal falls on February 28 or 29 and returns to March 31. Weekly schedules advance seven days. Each period bills the full price with 14-day terms, without proration. Auto-renew off or reaching the final period clears the next date. Review the subscription status separately in Clients.
4. Use New invoice for a one-time service or extra charge. Supply a unique reference suffix. Check all values before issuing. Issued invoices and payments have no edit, reversal or deletion action.
5. Select an invoice to record partial or full payments using a unique receipt reference per invoice. The overdue filter highlights unpaid balances after the due date. Copy the reminder text from the detail panel if needed. No messages are sent automatically.
6. Profitability groups lifetime billed amounts and non-voided campaign costs by client and currency. Contribution excludes overhead, payroll and other costs outside campaigns. No currency conversion is applied.

## Odoo

Choose a customer invoice workflow and verify the connection, company, account, journal and customer before confirming. Studio submits one tax-free description line using the original invoice amount and client name. The workflow may create a missing customer. The currency must match the Odoo company. Payments recorded in Studio do not register or reconcile payments in Odoo.

The Billing link allows one reserved workflow run per invoice. If posting is interrupted, review Workflows → History and Odoo before taking further action. An interrupted or failed reserved run can block another submission. Do not recreate the invoice to retry. Test first with a sandbox company.
