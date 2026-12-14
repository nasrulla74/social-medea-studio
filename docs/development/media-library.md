# Media Library setup

Back up PostgreSQL and securely retain the deployment's AI_CREDENTIAL_KEY before updating the API. The managed updater applies the additive media library migration and grants access to the API role. Update the API before starting the new desktop.

## Connect a private bucket

1. In Cloudflare R2, create a dedicated bucket in the default jurisdiction. Keep public access disabled. The desktop uses the standard account endpoint and needs no browser CORS policy.
2. Create an R2 API token with Object Read & Write access restricted to that bucket. Save the S3 Access Key ID and Secret Access Key in a password manager. Copy the Cloudflare Account ID separately.
3. As workspace owner or admin, open Media Library → R2 settings. Enter the account ID, bucket name and both keys. Choose **Verify and save**. The test writes a small connection-check object and checks it with HEAD.
4. The workspace is now pinned to that account and bucket. To rotate keys, create a new pair for the same bucket, use **Verify and rotate keys**, test a download, then revoke the old pair.

## Acceptance checks

- Choose a client and active brand. Drop several files or paste an image. Each file must be at most 100 MiB. Transfers run sequentially and use five-minute signed URLs. Retry an interrupted upload with the same original file.
- Upload an identical file under another name. Check that the same brand rejects it. Search by tag, change folders and mark a favorite.
- Preview an image, crop it and save a copy. Verify that the original remains available. Background removal uses color matching. Video playback depends on available codecs. Download documents to open them.
- On another signed-in device verify that the copy appears. Download it, archive it and restore it. Favorites and archive status are shared across the workspace. Activity shows the latest 30 events, including access requests.

## Recovery and usage

Back up the private bucket independently of PostgreSQL. The database holds file metadata, image thumbnails, activity and encrypted storage credentials. R2 holds the originals and edited files under studio/workspace/client/brand/asset IDs. Folder labels are metadata. Do not move objects or expire them with a lifecycle rule.

Archiving keeps the object. Library usage includes verified files, including archived items. It excludes test objects and unfinished uploads, so it can differ from Cloudflare billing. There is no automatic cleanup or permanent deletion.
