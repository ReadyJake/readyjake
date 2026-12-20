READYJAKE — Beta II Pilot RC5.2.8x
Local time zones for Fire Service Reports

Field Operations → Fire Service Reports → Change report time zone
(department administrator only). For Worcester select Eastern (Vermont)
or enter America/New_York and Save report time zone.

The report date/time, generated response timeline, approval time, report
list, incident-matching times, preview, downloaded PDF and print view use
the local time zone. EST/EDT and calendar date changes are automatic.
Priority: explicit report time zone, department numbering time zone,
valid device time zone, UTC only if no valid zone is available.
The standalone service-entry control remains device-local and is labeled
with the device time zone; its stored instant is displayed in the
department report time zone.

New approved reports retain the effective zone in their approval snapshot.
Older UTC reports can be rendered in the effective local zone with a note;
original stored approval, event timestamps, payload and snapshot are
unchanged. Previously downloaded PDFs are not changed. Existing reports
approved in a non-UTC zone retain that zone. Recognizable generated UTC
timeline entries are converted for display; manually entered free text
and ambiguous local times are not reinterpreted.

The new report time zone setting is department-specific and independent
of automatic run numbering. No incident, attendance, or dispatch times
are rewritten. Original dispatch log remains unchanged.

DEPLOY
1. Back up the database. If RC528w is installed, run RC528x.sql only.
   Otherwise apply required earlier migrations in order first.
2. Deploy index.html, app.js, app-rc528x-0c20c5a92743.js, about.html,
   how-to.html and station-test.html. Preserve config.js, push-config.js,
   sw.js, manifest, artwork and prior deployed versioned scripts.
   Do not publish SQL or README files.
3. Reload, select Eastern (Vermont) and save. Open an older UTC report,
   preview a new report, approve, then download both PDFs. Check date,
   timeline and approval time and verify the zone on a second device.
4. Live Supabase migration and phone testing were not performed.

LOCAL CHECKS
Node syntax; actual report PDF generator, with extracted text confirming
winter EST, summer EDT, local-date rollover, generated UTC timeline
conversion, manual time preservation and unchanged approval snapshot.
Package integrity and matching versioned script. Live server and device
tests remain outstanding.
