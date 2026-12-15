# Content Calendar and scheduling

Back up PostgreSQL before running the managed updater. The migration adds publication_slots and a unique parent key on content_posts. It preserves existing planned dates and creates no publication times automatically.

## Schedule a post

1. Save a post with a planned date in AI Content Studio. Open Content Calendar and choose the display timezone. The selection is saved for this workspace on this device.
2. Select the plan in Month, Week or Day. You can also drag it onto a day in Month or Week, or select the post in the editorial agenda and use **Schedule selected post**.
3. As an owner or administrator, set a future date and time, select platforms, and choose how many hours before each occurrence approval is due. Choose once, daily, weekly or monthly. Confirm the number of slots. Three weekly dates on two platforms reserve six slots.
4. Open **Queue** to see timed entries for 31 days beginning on the selected date. Use the arrows for other periods. The queue checks for updates every minute while active.
5. Open a slot or drag it to another date to change that occurrence. Confirm the change in the dialog. Cancelling one occurrence leaves the other slots and the post intact. After the last cancellation the original date appears as a plan again.

The editorial agenda always uses the original planned date. Scheduled times are stored as UTC instants. Switching timezone changes their display. Repeats use the original local clock time and end after at most 52 dates. A short month uses its last day and the following month resumes the original day when possible. Skipped or repeated local times during a clock change are rejected. Pick an unambiguous time.

## Approval and conflicts

All slots share the source post, media and approval. Use separate posts for different copy or separate approvals. Workspace readers can inspect schedules. Managers can draft and submit posts. Owners and admins manage schedules and approvals.

- **Awaiting approval** and **Overdue** mean the source post still needs approval. Deadlines are indicators in the app and do not send reminders.
- **Queued** and **Due** mean the approved post is ready for manual publishing before or after its target time, respectively. There is no social network delivery worker.
- **Blocked** identifies archived media, an archived brand or client, or copy exceeding the selected platform's character limit.
- A brand can reserve one slot per platform per minute. A collision rejects the entire request, including other platforms and repeat dates. Refresh before retrying a stale edit.

## Live checks

Use a test brand. Schedule a draft on two platforms, confirm both entries are on hold, then approve it and check both queue entries. Try the same schedule again and confirm there are no duplicates. Move one occurrence, change timezone and check the instant on another device. Cancel that occurrence and confirm the remaining entries and source post are unchanged.
