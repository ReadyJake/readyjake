READYJAKE — Beta II Pilot RC5.3.6
Member Quick Look — work session & meeting attendance

Prerequisites: installed RC535 (and earlier RC502).
1. Back up Supabase and run RC536.sql in SQL Editor.
   Expected status: RC536 installed.
2. Deploy index.html, app.js, app-rc536-50b54f4e8baa.js,
   about.html, how-to.html, and station-test.html.
   Preserve existing configuration, push worker, service worker, manifest,
   images, and previously deployed versioned scripts. Do not publish SQL or README.
3. Refresh ReadyJake, confirm RC5.3.6, and reopen the member's Quick Look.

The Quick Look and its activity CSV now combine attendance-only meetings/work
sessions and department-wide, attendance-enabled main Calendar meetings/work
sessions. Both the numerator and denominator use the same sources and date filter.
Only recorded attendance is credited; future, cancelled, restricted, non-attendance
calendar events and other departments are excluded. No records are created or
changed. Same event ID counts once per source; distinct calendar and legacy events
are separate records. Existing Officer Readiness already combines those ledgers
and remains unchanged, as do training and apparatus qualifications from RC535.

Verify on the member with the logged work session, using the correct date range.
If four eligible work sessions exist in total and the member attended one, expect
1 / 4 (25%). If the combined ledger has more eligible events, the denominator will
increase accordingly. Compare against Training & Activities history and attendance.
Check an unrecorded member, another department and a cancelled session. Confirm
CSV values match Quick Look. JS syntax and local aggregation fixtures passed
(SQLite adaptation); live Supabase and on-device tests remain outstanding.
