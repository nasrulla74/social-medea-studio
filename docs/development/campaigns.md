# Campaigns

Back up PostgreSQL and apply the managed API update before launching the desktop. The migration creates campaigns and campaign_expenses, and adds an optional campaign key to content_posts. Existing posts remain unassigned. No Meta connection is needed.

## Plan a campaign

1. Open Campaigns and choose New campaign. Select the client brand, set dates and platforms, then describe the objective, audience and creative brief.
2. Enter a budget and three-letter currency code. Amounts use two decimal places with no currency conversion. Set a success metric such as Leads, its target and the current manual count. Edit the campaign to update progress.
3. Select New post on the campaign. The composer starts with the first selected platform, campaign start date and the first 1,500 characters of the objective, audience and brief. Edit these before saving. Writing manually works without AI credentials.
4. To reuse content, choose Link posts. Only unassigned posts from the same brand are eligible. A post belongs to at most one campaign. Unlinking preserves its content, approval, media and schedule. Content Studio and Calendar can filter by campaign.
5. Record individual costs on Spending. Voiding an entry preserves the record and excludes it from totals. The currency locks after the first expense. Spend and results are entered manually and do not create accounting transactions.

Planning, Active, Paused and Completed describe the campaign. They do not start or stop publishing. Archiving preserves linked posts and existing publication slots. Manage any live deliveries separately in Social Connections. Duplicating a brief starts a new plan without copying expenses, results or posts.

Workspace readers can see campaign details including spending. Managers, admins and owners can edit campaigns, link posts and record or void expenses. Archive and restore require an admin or owner. Stale changes are rejected. Refresh and reopen the campaign before retrying.

## Acceptance checks

- Create a campaign with two platforms and a budget of MVR 1,000.00. Record 250.05 and 50.00. Verify 699.95 remains, then void 50.00 and verify 749.95 remains.
- Link an approved post and create a draft. Verify the approval count and filter the calendar by campaign. Confirm original dates and approved status remain intact.
- Open the same record on two devices and save a change on one. Confirm the second cannot overwrite it using the old revision.
- Duplicate the brief, then archive and restore the original. Check that the copy starts without content or spending and the original retains both.
