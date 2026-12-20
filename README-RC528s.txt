READYJAKE — Beta II Pilot RC5.2.8s
Customer Incident Reports | downloadable PDF

This release supersedes RC528r. It works from RC528q or RC528r.
Open Field Operations → Incidents & Attendance → Customer Incident Report
on a Fire or combined Fire + EMS incident. An authorized administrator or
officer with Attendance permission can save a draft, preview, approve and
download an actual US Letter PDF, including multi-page reports. Department name,
incident number/time (UTC), customer, service location, findings, response,
recommendations, approver and revision are included. Customer email is optional
and excluded from the PDF; optional department contact email is printed.
The PDF is produced locally on the device from the approved report snapshot.
No direct email delivery, email service, API key or edge function is required.
Manually share only with the authorized customer through department procedures.
Keep confidential internal narratives, dispatch logs, personnel or patient
information out of these reports. EMS-only cases are excluded.

DEPLOYMENT ORDER
1. Run RC528s.sql in Supabase after RC528c and its prerequisites. This is
   consolidated and also safe to run after RC528r. It keeps existing reports,
   relaxes the email requirement and disables the direct-email RPC grants.
   If you already deployed rj-fire-service-email, disable/remove that endpoint;
   do not use it in this release. No Resend setup is needed.
2. Upload index.html, app.js, app-rc528s-*.js, about.html, how-to.html and
   station-test.html. Keep config.js, push-config.js, manifest.json, sw.js,
   previous versioned JS and existing artwork. Do not publish SQL or README as
   public website files. RC528c.sql in the archive is unchanged.
3. Reload ReadyJake to the new release. Verify with a fictional Fire incident:
   save, preview, approve, download, open PDF and try a long report on iPhone.
   Test ordinary-member, other-department and EMS-only access denial.
   No database changes or deployment have been performed in production.

APPROVAL AND SHARING
Approved reports are locked. An officer may return an approved report with no
previous direct-send attempt to draft for correction; previously downloaded
copies cannot be recalled, and a corrected copy has a new revision. There is
not yet a log of manual delivery or a historical copy of every PDF revision.
Print / save as PDF remains available if a browser or non-Western character
cannot be handled by the built-in PDF font. iOS may show a PDF viewer or save
dialog instead of automatically filing it. Use the device's Share/Save to Files
option as needed.

VALIDATION
JS syntax, PDF parse and text extraction, actual one- and multi-page Letter
PDFs, Western accented letters, punctuation, escaping, draft blocking,
unsupported-character fallback, package integrity, and release consistency
tested locally. Supabase execution, browser/mobile download behavior, and
live cross-department permissions have not been tested in this environment.
