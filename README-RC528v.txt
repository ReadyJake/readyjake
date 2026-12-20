READYJAKE — Beta II Pilot RC5.2.8v
Expanded customer incident report

Field Operations → Customer Incident Reports. The expanded editor and
downloadable PDF follow the approved two-section sample. The form groups
incident/station/customer data, description and timeline, response, resource
usage, casualties/damage, investigation, evidence references, release-approved
witness summary, follow-up/recommendations, and recorded officer approval.
Dispatch and run numbers, department name and incident time come from the
incident record. Local time uses the configured department time zone (UTC
if none configured). "Use recorded response times" populates an editable
timeline from authorized existing response metrics only; no dispatch
narrative, clinical record, internal witness contacts or private evidence
is copied. Unknown optional fields print as Not recorded.

Officer approval is recorded under the signed-in account with server time.
The officer in charge is separately identified; a higher-authority approval
reference is optional, not a second authenticated approval or a cryptographic
signature. Evidence is a customer-approved text reference/description only,
not a file upload, storage, video attachment or legal evidence chain of custody.
This remains a Fire or Fire + EMS customer-facing report, not EMS patient
care reporting or a confidential internal investigation record. Existing
approved reports retain their original layout; an authorized officer may
return an eligible prior report to draft and complete the expanded form.

DEPLOY
1. If not installed, apply RC528s.sql and RC528u.sql in that order, after
   their prerequisites. Apply new RC528v.sql. The migration adds authorized
   expanded read/save/context RPCs and disables the prior read/write RPCs to
   prevent outdated clients overwriting drafts or exporting incomplete PDFs.
   The unapprove RPC and numbering settings remain unchanged.
2. Deploy index.html, app.js, app-rc528v-*.js, about.html, how-to.html and
   station-test.html. Preserve config.js, push-config.js, sw.js, manifest,
   earlier versioned scripts and artwork. Never publish SQL or README.
3. Reload ReadyJake and test a fictional Fire incident. Confirm the expanded
   fields, draft save, preview, approval, customer PDF, prior report download,
   other-department/ordinary-member access denial, and the phone download.
   Test a changed incident identifier between preview and approval, and
   verify the next approval requires a fresh preview.
4. No production deployment or live migration has been performed.

LOCAL CHECKS
JS syntax, form/SQL field parity, two-page PDF from actual browser generator,
long report (10 pages), text extraction, no printed customer email, legacy
one-page PDF, unsupported-character fallback, and package integrity.
Live Supabase migration, access tests and iPhone testing remain outstanding.
