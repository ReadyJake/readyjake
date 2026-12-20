READYJAKE — Beta II Pilot RC5.2.8w
Independent Fire Service Reports

Field Operations → Fire Service Reports → New service report.
Choose Dispatch log pending or Non-dispatched service; enter the service
date/time and fill the expanded report. Save it as a draft or preview and
approve. No incident ID, dispatch number or run number is required.
Saved service reports are listed separately from incidents without reports.
Search by location, incident/run number, type, status or association.
Pending and non-dispatched reports have separate counts. Independent service
records do not create synthetic calls or affect response-time analytics.

To link later, reopen a saved report, expand Attach to a dispatch incident
later, select a search date, Find matching incidents and confirm the correct
call. The report appears in the incident record next to the dispatch log.
Candidate search uses time proximity, type and incident/run numbers; the
existing importer deliberately omits addresses. No automatic link is made.
Current one-report-per-incident constraint remains; duplicate linking is
rejected, and the source dispatch log is unchanged. Linking an approved
report keeps the original approved PDF snapshot. Return to draft, review
and reapprove if the customer copy should include the newly linked numbers.
The app associates the report record with the incident; the PDF is generated
on demand, not uploaded as a second stored file.

Existing reports and their approval snapshots remain intact. Existing
department officer permissions, Fire/Fire+EMS matching and calls-module
setting remain. No patient care record. Customer PDF is downloaded/printed
and manually delivered, as in RC528v; automated email is not configured.
Connection required: offline queueing is not included.

DEPLOY
1. Back up the database. If already on RC528v, apply RC528w.sql only in
   Supabase SQL Editor. If not, apply required earlier migrations first
   (RC528s → RC528u → RC528v, with their existing prerequisites).
2. Deploy index.html, app.js, app-rc528w-f59c8604ecbb.js, about.html,
   how-to.html and station-test.html. Preserve config.js, push-config.js,
   sw.js, manifest, assets and previous deployed versioned JS. Do not
   publish SQL or README files.
3. Reload the app. Test with fictional data: standalone draft/approval/PDF;
   pending draft and later link; approved pending link preserving the PDF;
   linked incident record opening; duplicate link rejection; separate
   departments and ordinary-member denial; existing approved PDF; phone
   date/time entry and PDF download.
4. No production deployment or live Supabase migration was performed.

LOCAL CHECKS
Node syntax check; isolated mock workspace test for standalone draft,
preview, approval, PDF generation, late linking without snapshot mutation,
pending draft, and linked editor; actual generated PDF text extraction;
archive integrity and matching versioned bundle. Full browser test could
not run because the Chromium executable was missing; live DB migration,
permission tests and real-phone verification remain outstanding.
