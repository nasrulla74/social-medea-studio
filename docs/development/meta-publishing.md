# Facebook and Instagram publishing

The managed API runs a database-backed delivery worker. Connecting an account or saving a calendar entry does not authorize publishing. The API ships with delivery disabled.

## Configure Meta

1. Back up PostgreSQL and retain the existing AI_CREDENTIAL_KEY securely. Apply the managed update before starting the new desktop. It adds three tables and creates /etc/social-medea-api/meta.env if missing. Later updates preserve that file.
2. In Meta for Developers create or use an app with Facebook Login and Page management access. Set the valid OAuth redirect URI to exactly `https://api.appeul.com/api/v1/meta/callback`. The desktop API URL must be `https://api.appeul.com/api/v1`. For another installation use its own HTTPS domain in both locations.
3. Configure the app for pages_show_list, pages_read_engagement, pages_manage_posts, instagram_basic and instagram_content_publish. Use an app-role tester who can publish on a test Page. Link a professional Instagram account to that Page for Instagram discovery. Complete the applicable Meta verification, privacy and app review requirements before onboarding other users.
4. On the API host open the private configuration with `sudoedit /etc/social-medea-api/meta.env`. Set the following values using your actual app credentials. Keep them out of Git, chats and the desktop.

```dotenv
META_APP_ID=replace_with_numeric_id
META_APP_SECRET=replace_with_app_secret
META_GRAPH_VERSION=v24.0
META_PUBLISHING=false
```

Use a supported Graph version for your app. The managed Compose configuration supplies META_REDIRECT_URI. Apply changes on the VPS with the following commands. Recreating both services briefly interrupts API access.

```bash
sudo chmod 600 /etc/social-medea-api/meta.env
sudo sh -c 'cd /etc/social-medea-api && docker compose up -d --force-recreate --wait api https'
```

## Connect in the desktop

As an owner or admin, open Social Connections and choose Connect Facebook. Complete authorization in your default browser and paste the private pairing code into the same workspace within ten minutes. Select Find accounts, choose one Page or Instagram destination and a brand, then link. Repeat the login for each additional destination. Starting a new login invalidates the previous code.

Each brand can have one destination per supported platform. Each destination maps to a single brand per workspace. Reconnect the same destination to renew credentials. The dashboard shows the user token lifetime as a conservative reconnect date. Permissions can be revoked earlier. Disconnect removes the stored token from Studio. Revoke the integration in Meta separately if needed.

## Enable live delivery deliberately

First verify the destination IDs, timezones, account permissions and any pending jobs. To enable the API worker change META_PUBLISHING to true and recreate both services using the commands above. This setting applies to the entire API. Reverting to false pauses delivery. A pending job may run when re-enabled.

- For an approved Facebook or Instagram post, choose Publish now and confirm the actual destination and copy. The API polls every ten seconds. The desktop may close after confirmation.
- For scheduled posts open an approved future occurrence in Content Calendar. Save any time changes, reopen it, and choose Enable automatic publishing. Confirm each occurrence independently. Calendar slots with an active delivery are locked. Cancel the delivery in Social Connections before moving or cancelling its slot.
- Facebook supports text or one JPEG/PNG. Instagram requires one JPEG up to 8 MiB. Use Media Library to convert a PNG to JPEG before attaching it. Respect Meta's image dimension and aspect constraints. Videos, stories, carousels and reels are outside this release. Meta retrieves the approved image using a five-minute private R2 link.
- Check Social Connections for the remote ID. A direct post has one delivery per post and platform. Each authorized calendar occurrence is a separate delivery. Do not use both for the same intended publication.
- Definite failures can be retried manually. First attempts missed by over 15 minutes require review. Timeouts or interrupted writes with an uncertain outcome are marked unknown. Check the destination directly before considering a replacement. Studio does not automatically retry these requests. Cancelling a pending job never removes an already published post.
