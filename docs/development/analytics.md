# Batch 07 — Analytics and reporting

Back up PostgreSQL, update the managed API with `node infrastructure/managed/deploy.mjs --update` and restart the updated desktop app. This update adds daily metrics and reporting indexes. No Meta setup is required.

Open Analytics and choose 7, 30, 90 or up to 366 custom days. Dates include both endpoints in the workspace time zone. Each range compares with the immediately preceding range of equal length. Export CSV for the period totals, daily figures, breakdowns and campaign results. Narrow the range if a source exceeds 50,000 rows.

## Entering results

Managers, admins and owners can record daily figures for an active brand and platform, optionally linked to a campaign. Enter only that day's increments. Exclude campaign figures from entries outside campaigns to avoid double counting. Edit the existing row to correct it. Reload if someone else saved a newer revision.

Impressions, interactions, clicks, conversions and attributed revenue are manual. No provider insights are fetched. Leave unreported revenue blank. An explicit zero means no revenue. Revenue uses the campaign currency, which locks once revenue or expenses are recorded.

## Reading the report

- Posts use creation date and current status. Delivery jobs use scheduled date and current outcome. Campaign assignment reflects the current post. Historical totals can therefore change.
- Delivery success divides published jobs by published plus failed jobs. Pending, unknown and cancelled jobs do not contribute to that rate.
- Engagement divides likes, comments and shares by impressions.
- Campaign ROI subtracts non-voided expenses dated in the period from reported revenue, then divides by those expenses. Missing revenue or zero spend leaves ROI unavailable. Partial reporting can understate revenue. There is no currency conversion.
- Budget use compares lifetime spend with the full campaign budget. KPI progress reflects the current manually recorded value and target.

## Quick check

On a test campaign record 100 impressions, 7 likes, 1 comment and 2 shares. Expect 10% engagement. Record MVR 100 of expenses and MVR 200 of attributed revenue in the same period for 100% ROI. Check the CSV against the dashboard.
