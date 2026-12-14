# Brand knowledge

Deploy the API and desktop together. Existing brand JSON holds the references, so no migration or separate storage credentials are required.

Select **Brand Studio → brand name → Brand knowledge**. Workspace readers can view references. Owners, admins and managers can save changes on current brands. Close and reopen after a conflicting edit to review the latest version.

- Business stores public-facing information such as locations, hours and booking policies.
- Products & services holds up to 100 offerings with optional prices. These entries describe the brand and do not change billing or Odoo.
- FAQs stores up to 100 question and answer pairs.
- Documents stores up to 30 editable text references. Paste text or import UTF-8 TXT, MD or CSV files up to 160 KB and 40,000 characters each. The original file is not retained.
- AI instructions shares the profile’s existing instructions and pillars. Enter approved and prohibited terms on separate lines.

The saved knowledge payload is limited to 400,000 serialized characters. All users with workspace read access can read it. Keep confidential records out of brand profiles.

## AI analysis

The usual profile, terminology, pillars and instructions are included in each analysis. To send business details, offerings and FAQs, enable **Include business details** before generating. Only documents individually marked **Allow AI analysis** are sent with that option. Each analysis has a combined 65,000-character context limit. Disable some documents or shorten the inputs if needed. Review suggestions before approval.
