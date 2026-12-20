READYJAKE — Beta II Pilot RC5.2.8t
Dedicated Customer Incident Reports navigation

Dashboard → Field Operations → Customer Incident Reports.
The new officer-only tile opens a separate department-scoped incident list.
Select a reporting year, search by incident number, run number or incident
type, and open a Fire or combined Fire + EMS incident to draft, preview,
approve and download its customer PDF. Cancelled and EMS-only incidents
are excluded. The report buttons were removed from Incidents & Attendance
and its incident detail, so customer reports have a single dedicated home.
Existing reports, approval restrictions and PDF generation are unchanged.

DEPLOYMENT
If RC528s.sql has already been applied, no new SQL is needed. If not, run
the included RC528s.sql in Supabase after RC528c and its prerequisites.
RC528s supersedes the RC528r direct-email migration; no email provider
or edge function is needed. Do not publish SQL or this README publicly.
Upload index.html, app.js, app-rc528t-*.js, about.html, how-to.html and
station-test.html. Preserve config.js, push-config.js, manifest.json, sw.js,
existing artwork, and prior versioned scripts. Reload the new app.
Test the tile as an authorized officer; ordinary members should not see it.
Verify year/search, an eligible incident, report approval and PDF download.

VALIDATION
Local syntax and mocked UI tests confirmed department scoping, permission
gate, fire/combined filtering, search, opening the correct report, and
clearance on department change. Previous PDF logic and SQL are unchanged.
Live Supabase and iPhone browser validation not performed.
