# Batch 09 — Dashboard and Docker images

Back up PostgreSQL before running `node infrastructure/managed/deploy.mjs --update`. The new table records successful AI operations from the update onward. Start the updated desktop after the API has been verified.

## Dashboard

The dashboard refreshes once a minute while open. Current client counts, outstanding balances, pending approvals and publishing alerts are independent of the date filter. The schedule shows remaining slots through the next six calendar days, including slots that have no Meta delivery. Renewal dates include past due subscriptions. Open the linked modules to see full lists.

The 7, 30, 90 and custom day filters use inclusive workspace dates. They cover invoice issue dates, receipt dates, publication due dates, campaign expenses, last edits of posts and campaigns, and AI requests. Campaign targets and actuals reflect current values. The activity list shows recent changes to records, not an audit history.

Only owners and administrators receive the business panels. Currency totals stay separate. Average USD rates entered in the AI panel apply to the current dashboard session. Counts include successful post generation, artwork, brand analysis and accounting extraction. Estimates exclude failed requests, provider tests and earlier activity. Check the provider invoice for actual charges. Usage records contain workspace, time, provider, model and task without prompts or credentials.

## Freeing space on the Docker host

1. Open Servers → OVH PostgreSQL → Docker → Images. Filter by social-medea-api and sort by Created. Avoid cleanup during a deployment.
2. Keep the deployed image and at least one recent known-good rollback build. For each older build you no longer need, click its trash icon and check the server, tag and full image ID in the confirmation.
3. Refresh Images and check server disk usage in Overview. Shared layers, build cache and other files mean the reported image size can exceed the space recovered. The read-only command `sudo docker system df -v` shows shared and unique sizes on the host.

Deletion is restricted to owners and administrators. The app checks the selected server, SSH fingerprint, image ID, tag and container dependencies. It blocks multiple tags, running and stopped containers, and containers based on descendant images. Docker receives the full ID without force or parent pruning. There is no automatic deletion, bulk pruning, or volume removal. An unused image can still be needed for a future deployment. A deleted local build may require rebuilding from source.
