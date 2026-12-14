# AI Content Studio

Apply the managed API update before opening the new desktop. The migration creates content_posts and the updater grants the API role access. Existing brand profiles, knowledge documents and media stay in their original tables.

## Create and review a post

1. Select an active client brand and platform. Write a caption manually or enter a creative brief and choose a saved AI connection.
2. Generate variations and choose one to populate the editor. Review the claims, hashtags and visual prompt. Generation uses the current brand profile and brief. Including Brand Knowledge also sends business details, products, services, FAQs and documents marked for AI use. Private documents stay out of the prompt.
3. Optionally choose one brand image or video from Media Library. For a generated image select an OpenAI connection, review the image prompt, then generate. The separate image request uses gpt-image-1 with the selected connection's key and only the image prompt. Provider charges may apply. Save the preview to the brand's AI Studio folder to attach it. Configure private R2 storage first if you want to keep generated images.
4. Save the draft. A planned date is optional until submission. Dates are calendar days without a time zone or publication time. Content Calendar lists dated posts in date order, including drafts.
5. Submit the saved revision for review. A reviewer can approve it or return it with feedback. Approval locks that revision. Copy the caption and hashtags for manual use. No social network receives a post.

Owners and admins can generate and review. Managers can draft, attach existing media, and submit. Members and viewers have read access. Review does not enforce separation between author and approver.

## Live checks

- Use a test brand, a short brief and an inexpensive text model. Confirm that selecting a variation is required to change the caption. Verify the image model is available to the OpenAI project before requesting a paid image.
- Open a draft on two devices and save on the first. A stale save on the second should fail. Copy any wanted edits before refreshing and reopening the draft.
- Submit a dated post, request changes, edit and resubmit. Verify the approved post in the calendar using the brand and status filters.
- Check the final copy in the destination platform. Character counts are local editorial limits and cannot account for platform-specific URL or Unicode weighting.
